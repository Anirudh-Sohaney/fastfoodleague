-- Badge awards. The server is the only writer of user_badges; the app only displays them.
--
-- Rules (counted visits only; held and removed visits never count):
--   Big Spender        one order of $30 or more (real total, before the points cap)
--   Baja Blast Addict  5 Taco Bell runs within any 7 days
--   Loyal Soldier      10 runs at one chain
--   The Tourist        runs at 10 different chains
--   Drive-Thru Demon   #1 on your own friends board (all-time points, the board's tie rule),
--                      with at least one friend on the board and more than 0 points.
--                      It moves: when someone passes you, yours expires and your title clears.
-- The first four are permanent once earned. Chains are matched through private.chain_identity,
-- the same rules as src/lib/chains.ts. Every award or re-award posts to the feed; the existing
-- badge_notifications trigger adds the owner's notification.

-- Give `badge` to `who`, or bring back an expired Drive-Thru Demon. No-op when already held.
create function private.award_badge(who uuid, badge text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  changed int;
begin
  insert into public.user_badges (user_id, badge_id, earned_at, expires_at)
  values (who, badge, now(), null)
  on conflict (user_id, badge_id) do update
    set earned_at = now(), expires_at = null
    where public.user_badges.expires_at is not null and public.user_badges.expires_at <= now();
  get diagnostics changed = row_count;
  if changed > 0 then
    insert into public.feed_posts (user_id, kind, badge_id) values (who, 'badge', badge);
  end if;
end;
$$;

-- The four visit badges for one player.
create function private.check_visit_badges(who uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if exists (
    select 1 from public.visits v join public.visit_details d on d.visit_id = v.id
    where v.user_id = who and v.status = 'counted' and d.total_cents >= 3000
  ) then
    perform private.award_badge(who, 'big-spender');
  end if;

  if exists (
    with taco as (
      select v.created_at from public.visits v
      cross join lateral private.chain_identity(v.chain) ci
      where v.user_id = who and v.status = 'counted' and ci.display = 'Taco Bell'
    )
    select 1 from taco a
    where (select count(*) from taco b
           where b.created_at >= a.created_at and b.created_at < a.created_at + interval '7 days') >= 5
  ) then
    perform private.award_badge(who, 'baja-blast-addict');
  end if;

  if exists (
    select 1 from public.visits v
    cross join lateral private.chain_identity(v.chain) ci
    where v.user_id = who and v.status = 'counted'
    group by ci.key having count(*) >= 10
  ) then
    perform private.award_badge(who, 'loyal-soldier');
  end if;

  if (
    select count(distinct ci.key) from public.visits v
    cross join lateral private.chain_identity(v.chain) ci
    where v.user_id = who and v.status = 'counted'
  ) >= 10 then
    perform private.award_badge(who, 'the-tourist');
  end if;
end;
$$;

-- Players on `who`'s friends board: them plus accepted friends who still score
-- (the same set friends_leaderboard ranks).
create function private.friend_board(who uuid) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(x.id), array[who]) from (
    select who as id
    union
    select case when f.requester_id = who then f.addressee_id else f.requester_id end
    from public.friendships f
    where f.status = 'accepted' and who in (f.requester_id, f.addressee_id)
  ) x
  join public.profile_private pp on pp.id = x.id
  where pp.scoring_enabled or x.id = who;
$$;

-- Give or take Drive-Thru Demon for one player based on their own friends board right now.
create function private.refresh_demon(who uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  board uuid[] := private.friend_board(who);
  top boolean;
begin
  select cardinality(board) > 1 and r.rank = 1 and r.points > 0
    and coalesce((select pp.scoring_enabled from public.profile_private pp where pp.id = who), false)
  into top
  from private.rank_players(board, '-infinity', 'infinity') r
  where r.user_id = who;

  if coalesce(top, false) then
    perform private.award_badge(who, 'drive-thru-demon');
  else
    update public.user_badges set expires_at = now()
    where user_id = who and badge_id = 'drive-thru-demon'
      and (expires_at is null or expires_at > now());
    if found then
      update public.profiles set title_badge_id = null
      where id = who and title_badge_id = 'drive-thru-demon';
    end if;
  end if;
end;
$$;

-- A player's points changed: their own board and every friend's board (which includes them).
create function private.refresh_demon_around(who uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  p uuid;
begin
  foreach p in array private.friend_board(who) loop
    perform private.refresh_demon(p);
  end loop;
end;
$$;

-- Visits are written by submit-receipt and review-visit together with visit_details, so the
-- checks run at commit (deferred) when the order total is there too.
create function private.visit_badges() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  who uuid := coalesce(new.user_id, old.user_id);
begin
  if exists (select 1 from public.profiles where id = who) then
    perform private.check_visit_badges(who);
    perform private.refresh_demon_around(who);
  end if;
  return null;
end;
$$;

create constraint trigger visits_badges
after insert or update or delete on public.visits
deferrable initially deferred
for each row execute function private.visit_badges();

create constraint trigger visit_details_badges
after insert or update of total_cents on public.visit_details
deferrable initially deferred
for each row execute function private.visit_badges();

-- Friends joining, leaving or blocking change who is on each other's board.
create function private.friendship_badges() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op <> 'INSERT' then
    perform private.refresh_demon(old.requester_id);
    perform private.refresh_demon(old.addressee_id);
  end if;
  if tg_op <> 'DELETE' then
    perform private.refresh_demon(new.requester_id);
    perform private.refresh_demon(new.addressee_id);
  end if;
  return null;
end;
$$;

create trigger friendships_badges
after insert or update of status or delete on public.friendships
for each row execute function private.friendship_badges();

-- Scoring turned off (3 strikes) or back on moves a player off or onto every board.
create function private.scoring_badges() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.refresh_demon_around(new.id);
  return null;
end;
$$;

create trigger profile_private_badges
after update of scoring_enabled on public.profile_private
for each row when (old.scoring_enabled is distinct from new.scoring_enabled)
execute function private.scoring_badges();

revoke execute on function private.award_badge(uuid, text), private.check_visit_badges(uuid),
  private.friend_board(uuid), private.refresh_demon(uuid), private.refresh_demon_around(uuid),
  private.visit_badges(), private.friendship_badges(), private.scoring_badges()
  from public, anon, authenticated;

-- Catch up anyone who already qualifies.
do $$
declare
  p uuid;
begin
  for p in select id from public.profiles loop
    perform private.check_visit_badges(p);
    perform private.refresh_demon(p);
  end loop;
end;
$$;
