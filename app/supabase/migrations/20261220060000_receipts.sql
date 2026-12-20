-- Receipt pipeline, phase 1: the phone reads the receipt (ML Kit + src/lib/receipt/parse.ts),
-- the server decides whether it counts. Server OCR (check 5), device attestation (check 2),
-- perceptual hashes (7), recapture and AI-image detection (9, 10) and receipt-format matching
-- (12) come later; submit-receipt has a slot for the server's own read.
--
-- Flow: capture_token() when the camera opens -> photo upload to receipts/{user}/{uuid}.jpg ->
-- submit-receipt (Edge Function) runs the request checks -> public.record_receipt() writes the
-- visit, its details, the feed post and the owner's notification in one transaction.

-- ---------------------------------------------------------------------------
-- Tables (server only: RLS on, no policies, service role writes)
-- ---------------------------------------------------------------------------

-- One-time capture tokens: issued when the camera opens, valid 5 minutes, single use.
create table public.capture_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  issued_at timestamptz not null default now(),
  used_at timestamptz
);
create index capture_tokens_user_issued on public.capture_tokens (user_id, issued_at desc);

-- Every receipt ever claimed. Kept when the visit or account goes away, so a deleted and
-- re-made account can't claim the same receipt again.
create table public.receipt_fingerprints (
  hash text primary key,
  visit_id uuid references public.visits (id) on delete set null,
  user_id uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

-- Every submission and how it ended, for the hourly rate limit and tamper review.
create table public.receipt_attempts (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  outcome text not null,  -- counted | held | rejected:<reason> | duplicate
  created_at timestamptz not null default now()
);
create index receipt_attempts_user_created on public.receipt_attempts (user_id, created_at desc);

-- Strikes: one per removed visit (and, once attestation and server OCR exist, per tampering
-- reject). 2 in 30 days: every new receipt is held. 3: scoring turns off.
create table public.strikes (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  visit_id uuid references public.visits (id) on delete set null,
  reason text not null,
  created_at timestamptz not null default now(),
  unique (visit_id)
);
create index strikes_user_created on public.strikes (user_id, created_at desc);

do $$
declare t text;
begin
  foreach t in array array['capture_tokens','receipt_fingerprints','receipt_attempts','strikes'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;

-- Self-only receipt facts. The photo path and check failures live here, not on the
-- friends-visible visits row. held_points is what a held visit earns if a review releases it.
alter table public.visit_details
  add column photo_path text,
  add column check_failures text[] not null default '{}',
  add column fingerprint text,
  add column multiplier numeric(3, 2) not null default 1,
  add column held_points int;

-- ---------------------------------------------------------------------------
-- Rules
-- ---------------------------------------------------------------------------

-- The supported chains (the display names in src/lib/chains.ts KNOWN). Receipts from other
-- places can't score yet.
create function private.is_supported_chain(name text) returns boolean
language sql immutable set search_path = '' as $$
  select (select display from private.chain_identity(name)) = any (array[
    'McDonald''s','Taco Bell','Chick-fil-A','Wendy''s','Burger King','Sonic','Whataburger','Popeyes',
    'KFC','Subway','Chipotle','Raising Cane''s','Jack in the Box','Arby''s','Panda Express','Five Guys',
    'In-N-Out','Dairy Queen','Domino''s','Pizza Hut']);
$$;

-- Power Day multipliers, in one place: the US Central day after a decided rivalry, the winner
-- earns 1.5x and the loser 0.9x. A tie gives neither. Keep in step with POWER_DAY in rules.ts.
create function private.multiplier_at(who uuid, at timestamptz) returns numeric
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select case when r.winner_id = who then 1.5 else 0.9 end
    from public.rivalries r
    where r.status = 'done' and r.winner_id is not null and who in (r.challenger_id, r.opponent_id)
      and (at at time zone 'America/Chicago')::date = (r.ends_at at time zone 'America/Chicago')::date + 1
    order by r.ends_at desc
    limit 1
  ), 1.0);
$$;

-- Points for a counted visit: dollars capped at $30, times the multiplier, rounded.
create function private.receipt_points(total_cents int, multiplier numeric) returns int
language sql immutable set search_path = '' as $$
  select round(least(total_cents, 3000) * multiplier / 100.0)::int;
$$;

-- For the confirm sheet's preview. The server's result is still the final word.
create function public.receipt_multiplier() returns numeric
language sql stable security definer set search_path = '' as $$
  select private.multiplier_at(auth.uid(), now());
$$;

-- Called when the camera opens. At most 30 an hour per user.
create function public.capture_token() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  token uuid;
begin
  if me is null then raise exception 'authentication_required' using errcode = '42501'; end if;
  if (select count(*) from public.capture_tokens where user_id = me and issued_at > now() - interval '1 hour') >= 30 then
    raise exception 'too_many' using errcode = '54000';
  end if;
  delete from public.capture_tokens where user_id = me and issued_at < now() - interval '1 day';
  insert into public.capture_tokens (user_id) values (me) returning id into token;
  return jsonb_build_object('token', token, 'expiresAt', now() + interval '5 minutes');
end;
$$;

-- ---------------------------------------------------------------------------
-- Recording a receipt (service role only; called by submit-receipt after its checks)
-- ---------------------------------------------------------------------------

-- Writes the visit as counted or held. Raises 'duplicate_receipt' when the receipt was already
-- claimed (by anyone), 'invalid_receipt' when the fields break the rules. `failures` are the
-- hold reasons submit-receipt already found; this adds shared receipts, strikes and scoring off.
create function public.record_receipt(
  who uuid, chain text, store_number text, purchased_at timestamptz, total_cents int,
  order_number text, photo_path text, failures text[] default '{}'
) returns jsonb
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  ident record;
  fp text;
  holds text[] := coalesce(failures, '{}');
  mult numeric;
  pts int;
  visit uuid;
  counted boolean;
begin
  -- One receipt at a time per user, so two quick taps can't race past the checks.
  perform pg_advisory_xact_lock(hashtext('receipt'), hashtext(who::text));

  select * into ident from private.chain_identity(chain);
  if not private.is_supported_chain(chain)
     or purchased_at > now() + interval '10 minutes'
     or purchased_at < now() - interval '48 hours'
     or total_cents < 100 then
    raise exception 'invalid_receipt' using errcode = '22023';
  end if;

  -- Check 6, exact reuse: chain|store|purchase minute|total|order, normalized and hashed.
  fp := encode(sha256(convert_to(lower(concat_ws('|',
          ident.key,
          coalesce(regexp_replace(store_number, '\D', '', 'g'), ''),
          to_char(purchased_at at time zone 'UTC', 'YYYY-MM-DD HH24:MI'),
          total_cents::text,
          coalesce(regexp_replace(order_number, '\D', '', 'g'), ''))), 'UTF8')), 'hex');
  if exists (select 1 from public.receipt_fingerprints where hash = fp) then
    raise exception 'duplicate_receipt' using errcode = '23505';
  end if;

  -- Check 8, shared receipt: another user's visit at the same store within a minute.
  if store_number is not null and exists (
    select 1 from public.visits v
    join public.visit_details d on d.visit_id = v.id
    cross join lateral private.chain_identity(v.chain) c
    where v.user_id <> who and c.key = ident.key and d.store_number = store_number
      and abs(extract(epoch from v.purchased_at - purchased_at)) <= 60
  ) then
    holds := array_append(holds, 'shared');
  end if;

  -- Penalties: 2 strikes in 30 days hold everything; scoring off holds everything.
  if (select count(*) from public.strikes s where s.user_id = who and s.created_at > now() - interval '30 days') >= 2 then
    holds := array_append(holds, 'strikes');
  end if;
  if not (select pp.scoring_enabled from public.profile_private pp where pp.id = who) then
    holds := array_append(holds, 'scoring_off');
  end if;

  counted := cardinality(holds) = 0;
  mult := private.multiplier_at(who, now());
  pts := private.receipt_points(total_cents, mult);

  insert into public.visits (user_id, chain, purchased_at, points, status)
  values (who, chain, purchased_at, case when counted then pts else 0 end,
          case when counted then 'counted' else 'held' end::public.visit_status)
  returning id into visit;
  insert into public.visit_details (visit_id, user_id, store_number, total_cents, order_number,
                                    photo_path, check_failures, fingerprint, multiplier, held_points)
  values (visit, who, store_number, total_cents, order_number, photo_path, holds, fp, mult,
          case when counted then null else pts end);
  insert into public.receipt_fingerprints (hash, visit_id, user_id) values (fp, visit, who);

  if counted then
    insert into public.feed_posts (user_id, kind, visit_id) values (who, 'logged', visit);
  end if;
  -- The owner's own log history: created already read so it doesn't light the bell.
  insert into public.notifications (recipient_id, kind, actor_id, subject_id, text, read_at)
  values (who, 'logged', who, visit::text,
          case when counted
            then format('logged %s · $%s · +%s pts', ident.display, to_char(total_cents / 100.0, 'FM999990.00'), pts)
            else format('logged %s · under review', ident.display) end,
          now());

  return jsonb_build_object('visitId', visit, 'status', case when counted then 'counted' else 'held' end,
                            'points', case when counted then pts else 0 end, 'multiplier', mult,
                            'chain', ident.display);
end;
$$;

-- ---------------------------------------------------------------------------
-- Review (developer, from the SQL editor): release a held visit or remove any visit.
--   select public.review_visit('<visit id>', true);   -- release: it scores now
--   select public.review_visit('<visit id>', false);  -- remove: 0 points and a strike
-- ---------------------------------------------------------------------------

create function public.review_visit(visit uuid, release boolean) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v public.visits;
  d public.visit_details;
begin
  select * into v from public.visits where id = visit for update;
  if not found then raise exception 'not_found'; end if;
  select * into d from public.visit_details where visit_id = visit;
  if release then
    if v.status <> 'held' then raise exception 'not_held'; end if;
    update public.visits set status = 'counted', points = coalesce(d.held_points, 0) where id = visit;
    update public.visit_details set held_points = null where visit_id = visit;
    insert into public.feed_posts (user_id, kind, visit_id, created_at) values (v.user_id, 'logged', visit, now());
    return 'released';
  end if;
  update public.visits set status = 'removed', points = 0 where id = visit;
  delete from public.feed_posts where visit_id = visit;
  return 'removed';
end;
$$;

-- Removing a visit is a strike; 3 strikes in 30 days turn scoring off.
create function private.visit_strikes() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'removed' and old.status <> 'removed' then
    insert into public.strikes (user_id, visit_id, reason) values (new.user_id, new.id, 'removed')
    on conflict (visit_id) do nothing;
    if (select count(*) from public.strikes where user_id = new.user_id and created_at > now() - interval '30 days') >= 3 then
      update public.profile_private set scoring_enabled = false where id = new.user_id;
    end if;
  end if;
  return null;
end;
$$;
create trigger visits_strikes after update of status on public.visits
for each row execute function private.visit_strikes();

-- ---------------------------------------------------------------------------
-- Profile totals and streaks: profiles.total_points and streak_days were never kept up to date.
-- Recomputed from counted visits whenever one changes, and hourly so streaks lapse.
-- ---------------------------------------------------------------------------

create function private.refresh_score(who uuid) returns void
language sql security definer set search_path = '' as $$
  with days as (
    select distinct (v.created_at at time zone 'America/Chicago')::date as d
    from public.visits v where v.user_id = who and v.status = 'counted'
  ), runs as (
    select d, d - (row_number() over (order by d))::int as run from days
  ), latest as (
    select max(d) as last_day, count(*) as len from runs group by run order by max(d) desc limit 1
  )
  update public.profiles p set
    total_points = (select coalesce(sum(v.points), 0) from public.visits v where v.user_id = who and v.status = 'counted'),
    last_visit_day = (select last_day from latest),
    streak_days = coalesce((select len from latest
                            where last_day >= (now() at time zone 'America/Chicago')::date - 1), 0)
  where p.id = who;
$$;

create function private.visits_score() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.refresh_score(coalesce(new.user_id, old.user_id));
  return null;
end;
$$;
create trigger visits_score after insert or update of status, points or delete on public.visits
for each row execute function private.visits_score();

-- Streaks end when a Central day passes with no counted visit.
create function private.lapse_streaks() returns int
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  update public.profiles set streak_days = 0
  where streak_days > 0 and (last_visit_day is null
        or last_visit_day < (now() at time zone 'America/Chicago')::date - 1);
  get diagnostics n = row_count;
  return n;
end;
$$;

-- Bring every existing profile in line once.
do $$
declare p record;
begin
  for p in select id from public.profiles loop
    perform private.refresh_score(p.id);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------

revoke execute on function private.is_supported_chain(text), private.multiplier_at(uuid, timestamptz),
  private.receipt_points(int, numeric), private.refresh_score(uuid), private.lapse_streaks()
  from public, anon, authenticated;
revoke execute on function public.record_receipt(uuid, text, text, timestamptz, int, text, text, text[]),
  public.review_visit(uuid, boolean) from public, anon, authenticated;
grant execute on function public.record_receipt(uuid, text, text, timestamptz, int, text, text, text[]),
  public.review_visit(uuid, boolean) to service_role;
revoke execute on function public.capture_token(), public.receipt_multiplier() from public, anon;
grant execute on function public.capture_token(), public.receipt_multiplier() to authenticated, service_role;

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('lapse-streaks', '9 * * * *', 'select private.lapse_streaks()');
  end if;
end $$;

-- Receipt photos: each user uploads into their own folder; only the server reads them.
-- (Skipped in the plain-Postgres test harness, which has no storage schema.)
do $storage$
begin
  if to_regclass('storage.buckets') is null then return; end if;
  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('receipts', 'receipts', false, 409600, array['image/jpeg'])
  on conflict (id) do nothing;
  execute $p$
    create policy "receipts: upload to own folder" on storage.objects
      for insert to authenticated
      with check (bucket_id = 'receipts' and (storage.foldername(name))[1] = (select auth.uid())::text)
  $p$;
end;
$storage$;
