-- Receipt checks 7, 12 and 13 (docs/PRD.md "Fake receipt defense").
--   7  Edited reuse: submit-receipt sends a 64-bit perceptual hash of the photo; near matches hold.
--   12 Receipt format: checked in submit-receipt, which passes 'format' in failures. Nothing here.
--   13 Reported visit: a friend's "Fake receipt" report holds that visit and takes its points back
--      until a review releases or removes it.

-- Kept after the photo is deleted, like the fingerprint.
alter table public.visit_details add column phash bigint;

drop function public.record_receipt(uuid, text, text, timestamptz, int, text, text, text[]);

create function public.record_receipt(
  who uuid, chain text, store_number text, purchased_at timestamptz, total_cents int,
  order_number text, photo_path text, failures text[] default '{}', photo_hash bigint default null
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

  -- Check 7, edited reuse: a photo within 6 bits (of 64) of any photo from the last 30 days is
  -- most likely the same receipt photographed again, maybe with a changed total.
  if photo_hash is not null and exists (
    select 1 from public.visit_details d
    join public.visits v on v.id = d.visit_id
    where d.phash is not null and v.created_at > now() - interval '30 days'
      and bit_count((d.phash # photo_hash)::bit(64)) <= 6
  ) then
    holds := array_append(holds, 'similar_photo');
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
                                    photo_path, check_failures, fingerprint, multiplier, held_points, phash)
  values (visit, who, store_number, total_cents, order_number, photo_path, holds, fp, mult,
          case when counted then null else pts end, photo_hash);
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

revoke execute on function public.record_receipt(uuid, text, text, timestamptz, int, text, text, text[], bigint)
  from public, anon, authenticated;
grant execute on function public.record_receipt(uuid, text, text, timestamptz, int, text, text, text[], bigint)
  to service_role;

-- ---------------------------------------------------------------------------
-- Check 13: reported visits
-- ---------------------------------------------------------------------------

-- A "Fake receipt" report from a friend of the owner, on a counted visit from the last 7 days,
-- holds it: 0 points, no feed post, the points it had kept as held_points for the review.
-- A reporter can hold at most 5 visits a day, so one angry friend can't wipe a board.
create function private.reported_visit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v public.visits;
begin
  if new.reason <> 'Fake receipt' then return new; end if;
  if new.visit_id is null and new.feed_post_id is not null then
    select f.visit_id into new.visit_id from public.feed_posts f
    where f.id = new.feed_post_id and f.kind = 'logged' and f.user_id = new.target_user_id;
  end if;
  if new.visit_id is null then return new; end if;

  select * into v from public.visits where id = new.visit_id for update;
  if not found or v.user_id <> new.target_user_id or v.status <> 'counted'
     or v.created_at < now() - interval '7 days'
     or not private.are_friends(new.reporter_id, v.user_id) then
    return new;
  end if;
  if (select count(*) from public.visit_details d
      join public.reports r on r.visit_id = d.visit_id
      where r.reporter_id = new.reporter_id and 'reported' = any (d.check_failures)
        and r.created_at > now() - interval '1 day') >= 5 then
    return new;
  end if;

  update public.visit_details
  set held_points = v.points, check_failures = array_append(check_failures, 'reported')
  where visit_id = v.id;
  update public.visits set status = 'held', points = 0 where id = v.id;
  delete from public.feed_posts where visit_id = v.id;
  -- The post is gone; the report keeps pointing at the visit.
  new.feed_post_id := null;
  return new;
end;
$$;
create trigger reports_hold_visit before insert on public.reports
for each row execute function private.reported_visit();

revoke execute on function private.reported_visit() from public, anon, authenticated;
