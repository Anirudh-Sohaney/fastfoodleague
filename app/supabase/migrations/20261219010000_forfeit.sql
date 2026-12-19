-- Forfeit, and a test-only way past the rivalry wait.
--
-- Forfeiting ends an active rivalry now and the other player wins, exactly like a normal loss:
-- the winner gets a Power Day and the forfeiter a 0.9x day the next US Central day, and both
-- wait it out before another rivalry.
--
-- Test accounts (listed by an admin in private.test_accounts) can skip that wait for themselves
-- with dev_skip_rivalry_wait(). It only drops their own wait; the multiplier still applies.

alter table public.rivalries
  add column forfeited_by uuid references public.profiles (id) on delete set null;

create table private.test_accounts (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  note text,
  created_at timestamptz not null default now()
);

create table private.rivalry_wait_skips (
  user_id uuid not null references public.profiles (id) on delete cascade,
  rivalry_id uuid not null references public.rivalries (id) on delete cascade,
  primary key (user_id, rivalry_id)
);

revoke all on private.test_accounts, private.rivalry_wait_skips from public, anon, authenticated;
grant all on private.test_accounts, private.rivalry_wait_skips to service_role;

-- Same as before, but a test account's skipped rivalries no longer make them wait.
create or replace function private.rivalry_locked_until(who uuid) returns timestamptz
language sql stable security definer set search_path = '' as $$
  select case
    when exists (select 1 from public.rivalries r
                 where r.status = 'active' and who in (r.challenger_id, r.opponent_id))
      then 'infinity'::timestamptz
    else (
      select max(((r.ends_at at time zone 'America/Chicago')::date + 2)::timestamp at time zone 'America/Chicago')
      from public.rivalries r
      where r.status = 'done' and r.winner_id is not null and who in (r.challenger_id, r.opponent_id)
        and not exists (select 1 from private.rivalry_wait_skips s where s.user_id = who and s.rivalry_id = r.id)
      having max(((r.ends_at at time zone 'America/Chicago')::date + 2)::timestamp at time zone 'America/Chicago') > now()
    )
  end;
$$;

-- Give up an active rivalry: it ends now with scores so far, and the other player wins.
create function public.forfeit_rivalry(rivalry uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  r public.rivalries;
  c int;
  o int;
  winner uuid;
begin
  select * into r from public.rivalries where id = rivalry and status = 'active' for update;
  if not found or me is null or me not in (r.challenger_id, r.opponent_id) then
    raise exception 'no_rivalry' using errcode = 'P0002';
  end if;
  c := private.points_between(r.challenger_id, r.starts_at, now());
  o := private.points_between(r.opponent_id, r.starts_at, now());
  winner := case when me = r.challenger_id then r.opponent_id else r.challenger_id end;
  update public.rivalries
  set status = 'done', ends_at = now(), challenger_points = c, opponent_points = o,
      winner_id = winner, forfeited_by = me
  where id = rivalry;
  if private.are_friends(r.challenger_id, r.opponent_id) then
    insert into public.feed_posts (user_id, kind, rivalry_id, created_at)
    values (winner, 'rivalry_result', rivalry, now());
  end if;
end;
$$;

-- Test accounts only: stop waiting out the multiplier day from past rivalries.
create function public.dev_skip_rivalry_wait() returns int
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  n int;
begin
  if me is null or not exists (select 1 from private.test_accounts where user_id = me) then
    raise exception 'not_test_account' using errcode = '42501';
  end if;
  insert into private.rivalry_wait_skips (user_id, rivalry_id)
  select me, r.id from public.rivalries r
  where r.status = 'done' and r.winner_id is not null and me in (r.challenger_id, r.opponent_id)
  on conflict do nothing;
  get diagnostics n = row_count;
  return n;
end;
$$;

revoke execute on function public.forfeit_rivalry(uuid), public.dev_skip_rivalry_wait() from public, anon;
grant execute on function public.forfeit_rivalry(uuid), public.dev_skip_rivalry_wait() to authenticated, service_role;
