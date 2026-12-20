-- One rivalry at a time.
--
-- A player can be in one active rivalry and have one challenge out. They can't start another
-- rivalry until the multiplier day from their last one is over (the US Central day after it
-- ended; only when it had a winner), so a Power Day or 0.9x day never lands inside a rivalry
-- where the other player has none. Accepting a challenge cancels every other pending challenge
-- either player is part of.

-- At most one outgoing challenge per player.
create unique index rivalries_one_outgoing on public.rivalries (challenger_id) where status = 'pending';
create index rivalries_challenger on public.rivalries (challenger_id);

-- When `who` can next start a rivalry: null when free now, 'infinity' while a rivalry is active,
-- otherwise the end of the multiplier day after their last decided rivalry.
create function private.rivalry_locked_until(who uuid) returns timestamptz
language sql stable security definer set search_path = '' as $$
  select case
    when exists (select 1 from public.rivalries r
                 where r.status = 'active' and who in (r.challenger_id, r.opponent_id))
      then 'infinity'::timestamptz
    else (
      select max(((r.ends_at at time zone 'America/Chicago')::date + 2)::timestamp at time zone 'America/Chicago')
      from public.rivalries r
      where r.status = 'done' and r.winner_id is not null and who in (r.challenger_id, r.opponent_id)
      having max(((r.ends_at at time zone 'America/Chicago')::date + 2)::timestamp at time zone 'America/Chicago') > now()
    )
  end;
$$;

-- Serialize rivalry changes per player, in a fixed order so two players locking each other
-- can't deadlock.
create function private.lock_rivalry_players(a uuid, b uuid) returns void
language sql security definer set search_path = '' as $$
  select pg_advisory_xact_lock(hashtext('rivalry_player'), hashtext(x::text))
  from unnest(array[least(a, b), greatest(a, b)]) as x;
$$;

-- For the app: why the caller can't start or accept a rivalry right now, if they can't.
-- reason: 'active' (in a rivalry), 'outgoing' (a challenge is already out, can still accept),
-- 'cooldown' (multiplier day from the last rivalry); until is null for 'active' and 'outgoing'.
create function public.my_rivalry_lock() returns table (reason text, until timestamptz, rival uuid)
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  t timestamptz := private.rivalry_locked_until(me);
begin
  if t = 'infinity' then
    return query
      select 'active'::text, null::timestamptz,
             case when r.challenger_id = me then r.opponent_id else r.challenger_id end
      from public.rivalries r
      where r.status = 'active' and me in (r.challenger_id, r.opponent_id)
      limit 1;
  elsif t is not null then
    return query select 'cooldown'::text, t, null::uuid;
  else
    return query
      select 'outgoing'::text, null::timestamptz, r.opponent_id
      from public.rivalries r
      where r.status = 'pending' and r.challenger_id = me
      limit 1;
  end if;
end;
$$;

-- Challenge someone. Enforces: no self, no blocks, one live rivalry per pair, one rivalry at a
-- time for both players, one challenge out per player, and for non-friends both must be shown
-- on Everyone.
create or replace function public.create_rivalry(opponent uuid, length_days int) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  new_id uuid;
begin
  if me is null or opponent is null or opponent = me then
    raise exception 'invalid_target' using errcode = '22023';
  end if;
  if length_days not in (3, 7, 14) then
    raise exception 'invalid_length' using errcode = '22023';
  end if;
  if not exists (select 1 from public.profiles where id = opponent) or private.is_blocked(me, opponent) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  perform private.lock_rivalry_players(me, opponent);
  if exists (select 1 from public.rivalries r
             where r.status in ('pending', 'active')
               and (r.challenger_id, r.opponent_id) in ((me, opponent), (opponent, me))) then
    raise exception 'already_live' using errcode = '23505';
  end if;
  if private.rivalry_locked_until(me) is not null then
    raise exception 'you_busy' using errcode = '42501';
  end if;
  if exists (select 1 from public.rivalries where challenger_id = me and status = 'pending') then
    raise exception 'challenge_out' using errcode = '42501';
  end if;
  if private.rivalry_locked_until(opponent) is not null then
    raise exception 'opponent_busy' using errcode = '42501';
  end if;
  if not private.are_friends(me, opponent)
     and (not exists (select 1 from public.profile_private where id = me and show_on_everyone)
          or not exists (select 1 from public.profile_private where id = opponent and show_on_everyone)) then
    raise exception 'not_on_everyone' using errcode = '42501';
  end if;

  insert into public.rivalries (challenger_id, opponent_id, days)
  values (me, opponent, length_days)
  returning id into new_id;
  return new_id;
exception
  when unique_violation then
    raise exception 'challenge_out' using errcode = '42501';
end;
$$;

-- The opponent accepts (the clock starts now) or declines. The challenger can cancel while
-- pending. Accepting needs both players free, then cancels every other pending challenge either
-- of them is part of.
create or replace function public.respond_rivalry(rivalry uuid, accept boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  r public.rivalries;
begin
  select * into r from public.rivalries where id = rivalry and status = 'pending';
  if not found or me not in (r.challenger_id, r.opponent_id) then
    raise exception 'no_challenge' using errcode = 'P0002';
  end if;
  if not accept then
    delete from public.rivalries where id = rivalry and status = 'pending';
    return;
  end if;
  if me <> r.opponent_id then
    raise exception 'not_opponent' using errcode = '42501';
  end if;

  perform private.lock_rivalry_players(r.challenger_id, r.opponent_id);
  select * into r from public.rivalries where id = rivalry and status = 'pending' for update;
  if not found then
    raise exception 'no_challenge' using errcode = 'P0002';
  end if;
  if private.rivalry_locked_until(r.opponent_id) is not null then
    raise exception 'you_busy' using errcode = '42501';
  end if;
  if private.rivalry_locked_until(r.challenger_id) is not null then
    raise exception 'opponent_busy' using errcode = '42501';
  end if;

  update public.rivalries
  set status = 'active', starts_at = now(), ends_at = now() + make_interval(days => r.days)
  where id = rivalry;
  delete from public.rivalries x
  where x.status = 'pending' and x.id <> rivalry
    and (x.challenger_id in (r.challenger_id, r.opponent_id) or x.opponent_id in (r.challenger_id, r.opponent_id));
end;
$$;

revoke execute on function private.rivalry_locked_until(uuid), private.lock_rivalry_players(uuid, uuid)
  from public, anon, authenticated;
grant execute on function private.rivalry_locked_until(uuid), private.lock_rivalry_players(uuid, uuid)
  to service_role;
revoke execute on function public.my_rivalry_lock() from public, anon;
grant execute on function public.my_rivalry_lock() to authenticated, service_role;
