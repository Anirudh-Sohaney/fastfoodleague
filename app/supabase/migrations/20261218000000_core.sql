-- Fast Food League core schema: profiles, friends, visits, feed, badges, rivalries, reports.
-- See docs/PRD.md (Data model). Rules that hold everywhere below:
--   * Every table has row-level security.
--   * The app never writes points, visits, streaks or badges. Those columns are written only by
--     Edge Functions (service role) or by the security-definer functions in this file.
--   * Strangers only ever see the public card (username, avatar color, title, points, streak),
--     and only through functions that return exactly those fields.
--   * Blocking hides two users from each other everywhere.
-- Receipt pipeline tables (photos, fingerprints, capture tokens, strikes) come in a later migration.

create schema if not exists private;
grant usage on schema private to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------------

create type public.friendship_status as enum ('pending', 'accepted', 'blocked');
create type public.visit_status as enum ('counted', 'held', 'removed');
create type public.feed_kind as enum ('logged', 'badge', 'rivalry_result');
create type public.rivalry_status as enum ('pending', 'active', 'done');
create type public.board_period as enum ('week', 'all');

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.badges (
  id text primary key,
  name text not null,
  description text not null,
  sort int not null default 0
);

insert into public.badges (id, name, description, sort) values
  ('big-spender', 'Big Spender', 'Log a single order of $30 or more', 1),
  ('drive-thru-demon', 'Drive-Thru Demon', 'Hold #1 on your friends'' board', 2),
  ('baja-blast-addict', 'Baja Blast Addict', '5 Taco Bell runs in 7 days', 3),
  ('loyal-soldier', 'Loyal Soldier', '10 visits at one chain', 4),
  ('the-tourist', 'The Tourist', 'Visits at 10 different chains', 5);

-- What friends can see. Created by the validate-profile Edge Function after its username check.
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9_.]{3,20}$'),
  first_name text not null check (char_length(first_name) between 1 and 40),
  avatar_tone text not null default 'primary'
    check (avatar_tone in ('primary', 'win', 'highlight', 'soft', 'ink')), -- theme tokens, see Avatar
  title_badge_id text references public.badges (id) on delete set null,
  total_points int not null default 0,
  streak_days int not null default 0,
  last_visit_day date,
  created_at timestamptz not null default now()
);

-- What only the user (and the server) can see. Kept apart so friends never get these columns.
create table public.profile_private (
  id uuid primary key references public.profiles (id) on delete cascade,
  birth_year int check (birth_year between 1900 and 2100), -- null for Apple and Google sign-ups
  reminder_time time default '09:00',                       -- null = reminder off
  show_on_everyone boolean not null default true,
  scoring_enabled boolean not null default true             -- false after 3 strikes
);

-- One row per pair of users. For 'blocked', requester_id is the user who blocked.
create table public.friendships (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.profiles (id) on delete cascade,
  addressee_id uuid not null references public.profiles (id) on delete cascade,
  status public.friendship_status not null default 'pending',
  created_at timestamptz not null default now(),
  check (requester_id <> addressee_id)
);
create unique index friendships_pair on public.friendships
  (least(requester_id, addressee_id), greatest(requester_id, addressee_id));
create index friendships_addressee on public.friendships (addressee_id);

-- The friends-visible part of a visit. Written only by submit-receipt / review-visit.
create table public.visits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  chain text not null,
  purchased_at timestamptz not null,
  points int not null default 0 check (points >= 0),
  status public.visit_status not null,
  created_at timestamptz not null default now()  -- capture time; decides the board period
);
create index visits_user_created on public.visits (user_id, created_at);
create index visits_counted_created on public.visits (created_at) where status = 'counted';

-- The self-only part of a visit: real spend and anything that could locate the user.
create table public.visit_details (
  visit_id uuid primary key references public.visits (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  store_number text,
  total_cents int not null check (total_cents >= 0),
  order_number text
);
create index visit_details_user on public.visit_details (user_id);

create table public.user_badges (
  user_id uuid not null references public.profiles (id) on delete cascade,
  badge_id text not null references public.badges (id) on delete cascade,
  earned_at timestamptz not null default now(),
  expires_at timestamptz, -- Drive-Thru Demon moves when someone passes you
  primary key (user_id, badge_id)
);

create table public.rivalries (
  id uuid primary key default gen_random_uuid(),
  challenger_id uuid not null references public.profiles (id) on delete cascade,
  opponent_id uuid not null references public.profiles (id) on delete cascade,
  status public.rivalry_status not null default 'pending',
  days int not null check (days in (3, 7, 14)),
  starts_at timestamptz,
  ends_at timestamptz,
  challenger_points int not null default 0,
  opponent_points int not null default 0,
  winner_id uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  check (challenger_id <> opponent_id)
);
-- One live (pending or active) rivalry per pair.
create unique index rivalries_live_pair on public.rivalries
  (least(challenger_id, opponent_id), greatest(challenger_id, opponent_id))
  where status in ('pending', 'active');
create index rivalries_opponent on public.rivalries (opponent_id);

create table public.feed_posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind public.feed_kind not null,
  visit_id uuid references public.visits (id) on delete cascade,
  badge_id text references public.badges (id) on delete cascade,
  rivalry_id uuid references public.rivalries (id) on delete cascade,
  created_at timestamptz not null default now(),
  check (
    (kind = 'logged' and visit_id is not null) or
    (kind = 'badge' and badge_id is not null) or
    (kind = 'rivalry_result' and rivalry_id is not null)
  )
);
create index feed_posts_user_created on public.feed_posts (user_id, created_at desc);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  target_user_id uuid not null references public.profiles (id) on delete cascade,
  visit_id uuid references public.visits (id) on delete set null,
  feed_post_id uuid references public.feed_posts (id) on delete set null,
  reason text not null check (char_length(reason) between 1 and 500),
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Helpers (private schema: not exposed through the API)
-- ---------------------------------------------------------------------------

create function private.are_friends(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.friendships f
    where f.status = 'accepted'
      and least(f.requester_id, f.addressee_id) = least(a, b)
      and greatest(f.requester_id, f.addressee_id) = greatest(a, b)
  );
$$;

create function private.is_blocked(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.friendships f
    where f.status = 'blocked'
      and least(f.requester_id, f.addressee_id) = least(a, b)
      and greatest(f.requester_id, f.addressee_id) = greatest(a, b)
  );
$$;

-- Self or an accepted friend.
create function private.can_see(viewer uuid, owner uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select viewer = owner or private.are_friends(viewer, owner);
$$;

-- Boards and streaks run on US Central calendar days.
create function private.central_day_start(at timestamptz) returns timestamptz
language sql immutable set search_path = '' as $$
  select date_trunc('day', at at time zone 'America/Chicago') at time zone 'America/Chicago';
$$;

-- Start of the board period that contains `at`. 'week' starts Monday 12:00 AM Central.
create function private.period_start(period public.board_period, at timestamptz) returns timestamptz
language sql immutable set search_path = '' as $$
  select case period
    when 'week' then date_trunc('week', at at time zone 'America/Chicago') at time zone 'America/Chicago'
    else '-infinity'::timestamptz
  end;
$$;

-- Public card for any user the caller may see: never first name, birth year, visits or spend.
create function private.title_name(badge text) returns text
language sql stable security definer set search_path = '' as $$
  select b.name from public.badges b where b.id = badge;
$$;

-- Rank `players` by points earned in [from_at, to_at). Ties go to whoever reached the score first.
create function private.rank_players(players uuid[], from_at timestamptz, to_at timestamptz)
returns table (user_id uuid, points bigint, rank bigint)
language sql stable security definer set search_path = '' as $$
  with totals as (
    select p.id,
           coalesce(sum(v.points), 0) as points,
           max(v.created_at) as reached,
           p.created_at as joined
    from unnest(players) as u(id)
    join public.profiles p on p.id = u.id
    left join public.visits v
      on v.user_id = p.id and v.status = 'counted'
     and v.created_at >= from_at and v.created_at < to_at
    group by p.id, p.created_at
  )
  select t.id, t.points,
         row_number() over (order by t.points desc, t.reached asc nulls last, t.joined asc, t.id)
  from totals t;
$$;

-- ---------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------

alter table public.badges enable row level security;
alter table public.profiles enable row level security;
alter table public.profile_private enable row level security;
alter table public.friendships enable row level security;
alter table public.visits enable row level security;
alter table public.visit_details enable row level security;
alter table public.user_badges enable row level security;
alter table public.rivalries enable row level security;
alter table public.feed_posts enable row level security;
alter table public.reports enable row level security;

-- Signed-out clients get nothing. Signed-in clients get only what the policies below allow,
-- and write only the few columns granted here; everything else goes through functions.
revoke all on all tables in schema public from anon, authenticated;
grant select on all tables in schema public to authenticated;
grant update (avatar_tone) on public.profiles to authenticated;
grant update (reminder_time, show_on_everyone) on public.profile_private to authenticated;
grant insert (target_user_id, visit_id, feed_post_id, reason) on public.reports to authenticated;
grant all on all tables in schema public to service_role;

create policy "badges: anyone signed in" on public.badges
  for select to authenticated using (true);

create policy "profiles: self and friends" on public.profiles
  for select to authenticated using (private.can_see((select auth.uid()), id));
create policy "profiles: self updates" on public.profiles
  for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "profile_private: self" on public.profile_private
  for select to authenticated using (id = (select auth.uid()));
create policy "profile_private: self updates" on public.profile_private
  for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "friendships: both parties" on public.friendships
  for select to authenticated
  using ((select auth.uid()) in (requester_id, addressee_id)
         -- the blocked user never learns who blocked them
         and (status <> 'blocked' or requester_id = (select auth.uid())));

create policy "visits: counted ones to self and friends" on public.visits
  for select to authenticated
  using (user_id = (select auth.uid())
         or (status = 'counted' and private.are_friends((select auth.uid()), user_id)));

create policy "visit_details: self" on public.visit_details
  for select to authenticated using (user_id = (select auth.uid()));

create policy "user_badges: self and friends" on public.user_badges
  for select to authenticated using (private.can_see((select auth.uid()), user_id));

create policy "rivalries: both parties, and friends when the two are friends" on public.rivalries
  for select to authenticated
  using (
    (select auth.uid()) in (challenger_id, opponent_id)
    or (status <> 'pending'
        and private.are_friends(challenger_id, opponent_id)
        and (private.are_friends((select auth.uid()), challenger_id)
             or private.are_friends((select auth.uid()), opponent_id)))
  );

create policy "feed_posts: self and friends" on public.feed_posts
  for select to authenticated using (private.can_see((select auth.uid()), user_id));

create policy "reports: file as yourself" on public.reports
  for insert to authenticated
  with check (reporter_id = (select auth.uid()) and target_user_id <> (select auth.uid()));
-- No select policy on reports: nobody reads them through the API (admin only).

-- ---------------------------------------------------------------------------
-- Functions the app calls (RPC). All security definer, all keyed to auth.uid().
-- ---------------------------------------------------------------------------

-- The caller's own profile plus private settings.
create function public.get_my_profile()
returns table (
  id uuid, username text, first_name text, avatar_tone text, title_badge_id text,
  total_points int, streak_days int, birth_year int, reminder_time time,
  show_on_everyone boolean, scoring_enabled boolean, created_at timestamptz
)
language sql stable security definer set search_path = '' as $$
  select p.id, p.username, p.first_name, p.avatar_tone, p.title_badge_id,
         p.total_points, p.streak_days, pp.birth_year, pp.reminder_time,
         pp.show_on_everyone, pp.scoring_enabled, p.created_at
  from public.profiles p
  join public.profile_private pp on pp.id = p.id
  where p.id = auth.uid();
$$;

create function public.username_available(name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select name ~ '^[a-z0-9_.]{3,20}$'
     and not exists (select 1 from public.profiles p where p.username = lower(name));
$$;

-- Public cards for a set of users the caller has a reason to see: friends, people with a request
-- or rivalry with the caller, and anyone shown on Everyone. Blocked pairs get nothing.
create function public.public_cards(ids uuid[])
returns table (id uuid, username text, avatar_tone text, title text, points int, streak_days int)
language sql stable security definer set search_path = '' as $$
  select p.id, p.username, p.avatar_tone, private.title_name(p.title_badge_id),
         p.total_points, p.streak_days
  from public.profiles p
  join public.profile_private pp on pp.id = p.id
  where p.id = any(ids)
    and not private.is_blocked(auth.uid(), p.id)
    and (
      p.id = auth.uid()
      or pp.show_on_everyone
      or exists (select 1 from public.friendships f
                 where f.status <> 'blocked'
                   and least(f.requester_id, f.addressee_id) = least(auth.uid(), p.id)
                   and greatest(f.requester_id, f.addressee_id) = greatest(auth.uid(), p.id))
      or exists (select 1 from public.rivalries r
                 where (r.challenger_id, r.opponent_id) in ((auth.uid(), p.id), (p.id, auth.uid())))
    );
$$;

-- Username search for adding friends and picking rivals. Prefix match over players shown on
-- Everyone; people who opted out are found only by their exact username (as from an invite link).
create function public.search_users(query text)
returns table (id uuid, username text, avatar_tone text, title text, points int, streak_days int,
               relation text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.username, p.avatar_tone, private.title_name(p.title_badge_id),
         p.total_points, p.streak_days,
         coalesce((select case
                     when f.status = 'accepted' then 'friend'
                     when f.requester_id = auth.uid() then 'requested'
                     else 'incoming' end
                   from public.friendships f
                   where least(f.requester_id, f.addressee_id) = least(auth.uid(), p.id)
                     and greatest(f.requester_id, f.addressee_id) = greatest(auth.uid(), p.id)),
                  'none')
  from public.profiles p
  join public.profile_private pp on pp.id = p.id
  where char_length(query) >= 2
    and p.username like replace(replace(replace(lower(query), '\', '\\'), '_', '\_'), '%', '\%') || '%'
    and p.id <> auth.uid()
    and not private.is_blocked(auth.uid(), p.id)
    and (pp.show_on_everyone or p.username = lower(query) or private.are_friends(auth.uid(), p.id))
  order by p.username = lower(query) desc, p.username
  limit 20;
$$;

-- Friend requests to and from the caller, with public cards (requesters aren't friends yet).
create function public.friend_requests()
returns table (id uuid, username text, avatar_tone text, title text, points int, streak_days int,
               direction text, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select c.*, case when f.addressee_id = auth.uid() then 'incoming' else 'outgoing' end, f.created_at
  from public.friendships f
  cross join lateral public.public_cards(array[
    case when f.addressee_id = auth.uid() then f.requester_id else f.addressee_id end]) c
  where f.status = 'pending' and auth.uid() in (f.requester_id, f.addressee_id)
  order by f.created_at desc;
$$;

create function public.blocked_users()
returns table (id uuid, username text, avatar_tone text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.username, p.avatar_tone
  from public.friendships f
  join public.profiles p on p.id = f.addressee_id
  where f.status = 'blocked' and f.requester_id = auth.uid()
  order by p.username;
$$;

-- Send a request. If they already asked the caller, this accepts it instead.
create function public.send_friend_request(target uuid) returns public.friendship_status
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  row public.friendships;
begin
  if me is null or target is null or target = me then
    raise exception 'invalid_target' using errcode = '22023';
  end if;
  if not exists (select 1 from public.profiles where id = target) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;

  select * into row from public.friendships f
  where least(f.requester_id, f.addressee_id) = least(me, target)
    and greatest(f.requester_id, f.addressee_id) = greatest(me, target)
  for update;

  if not found then
    insert into public.friendships (requester_id, addressee_id) values (me, target);
    return 'pending';
  end if;
  if row.status = 'blocked' then
    -- Same answer as "not found" so a blocked user can't tell they were blocked.
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if row.status = 'pending' and row.addressee_id = me then
    update public.friendships set status = 'accepted' where id = row.id;
    return 'accepted';
  end if;
  return row.status;
end;
$$;

create function public.respond_friend_request(requester uuid, accept boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if accept then
    update public.friendships set status = 'accepted'
    where requester_id = requester and addressee_id = auth.uid() and status = 'pending';
  else
    delete from public.friendships
    where requester_id = requester and addressee_id = auth.uid() and status = 'pending';
  end if;
  if not found then
    raise exception 'no_request' using errcode = 'P0002';
  end if;
end;
$$;

-- Unfriend, or withdraw a request the caller sent. Never clears a block.
create function public.remove_friend(other uuid) returns void
language sql security definer set search_path = '' as $$
  delete from public.friendships f
  where f.status <> 'blocked'
    and least(f.requester_id, f.addressee_id) = least(auth.uid(), other)
    and greatest(f.requester_id, f.addressee_id) = greatest(auth.uid(), other);
$$;

-- Blocking ends the friendship and any live rivalry, and hides both users from each other.
create function public.block_user(other uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if me is null or other is null or other = me then
    raise exception 'invalid_target' using errcode = '22023';
  end if;
  if not exists (select 1 from public.profiles where id = other) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  -- If they already blocked the caller, leave their block in place.
  if private.is_blocked(me, other) then
    return;
  end if;
  delete from public.friendships f
  where least(f.requester_id, f.addressee_id) = least(me, other)
    and greatest(f.requester_id, f.addressee_id) = greatest(me, other);
  insert into public.friendships (requester_id, addressee_id, status) values (me, other, 'blocked');
  delete from public.rivalries r
  where r.status in ('pending', 'active')
    and (r.challenger_id, r.opponent_id) in ((me, other), (other, me));
end;
$$;

create function public.unblock_user(other uuid) returns void
language sql security definer set search_path = '' as $$
  delete from public.friendships
  where status = 'blocked' and requester_id = auth.uid() and addressee_id = other;
$$;

-- Pick a title from the caller's own earned, unexpired badges (null clears it).
create function public.set_title(badge text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if badge is not null and not exists (
    select 1 from public.user_badges b
    where b.user_id = auth.uid() and b.badge_id = badge
      and (b.expires_at is null or b.expires_at > now())
  ) then
    raise exception 'badge_not_earned' using errcode = '42501';
  end if;
  update public.profiles set title_badge_id = badge where id = auth.uid();
end;
$$;

-- Profile stats: visits, total spent and top chain. Self and friends only.
create function public.profile_stats(target uuid)
returns table (visits bigint, total_spent_cents bigint, top_chain text, top_chain_visits bigint)
language sql stable security definer set search_path = '' as $$
  with mine as (
    select v.chain, d.total_cents
    from public.visits v
    left join public.visit_details d on d.visit_id = v.id
    where v.user_id = target and v.status = 'counted'
  ), top as (
    select chain, count(*) as n from mine group by chain order by n desc, chain limit 1
  )
  select (select count(*) from mine),
         (select coalesce(sum(total_cents), 0) from mine),
         (select chain from top),
         (select n from top)
  where private.can_see(auth.uid(), target);
$$;

-- Hall of Shame: the caller and their accepted friends. Movement is yesterday's rank minus today's,
-- with yesterday's standings taken at today's 12:00 AM Central.
create function public.friends_leaderboard(period public.board_period)
returns table (id uuid, username text, first_name text, avatar_tone text, title text,
               points bigint, streak_days int, rank bigint, move bigint)
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  today timestamptz := private.central_day_start(now());
  players uuid[];
begin
  select array_agg(x.id) into players from (
    select me as id
    union
    select case when f.requester_id = me then f.addressee_id else f.requester_id end
    from public.friendships f
    where f.status = 'accepted' and me in (f.requester_id, f.addressee_id)
  ) x
  join public.profile_private pp on pp.id = x.id
  where pp.scoring_enabled or x.id = me;

  return query
  select p.id, p.username, p.first_name, p.avatar_tone, private.title_name(p.title_badge_id),
         now_r.points, p.streak_days, now_r.rank,
         -- No movement on someone's first day: they had no rank yesterday.
         case when p.created_at >= today then 0 else then_r.rank - now_r.rank end
  from private.rank_players(players, private.period_start(period, now()), 'infinity') now_r
  join private.rank_players(players, private.period_start(period, today - interval '1 second'), today) then_r
    on then_r.user_id = now_r.user_id
  join public.profiles p on p.id = now_r.user_id
  order by now_r.rank;
end;
$$;

-- Everyone board: top 100 plus the caller's own row, public-card fields only. Skips users who
-- opted out, users with scoring off, and anyone in a block with the caller. The caller always
-- sees their own rank, even when opted out.
create function public.everyone_leaderboard(period public.board_period)
returns table (id uuid, username text, avatar_tone text, title text,
               points bigint, streak_days int, rank bigint, move bigint)
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  today timestamptz := private.central_day_start(now());
  players uuid[];
begin
  select array_agg(pp.id) into players
  from public.profile_private pp
  where pp.id = me
     or (pp.show_on_everyone and pp.scoring_enabled and not private.is_blocked(me, pp.id));

  return query
  select p.id, p.username, p.avatar_tone, private.title_name(p.title_badge_id),
         now_r.points, p.streak_days, now_r.rank,
         -- No movement on someone's first day: they had no rank yesterday.
         case when p.created_at >= today then 0 else then_r.rank - now_r.rank end
  from private.rank_players(players, private.period_start(period, now()), 'infinity') now_r
  join private.rank_players(players, private.period_start(period, today - interval '1 second'), today) then_r
    on then_r.user_id = now_r.user_id
  join public.profiles p on p.id = now_r.user_id
  where now_r.rank <= 100 or p.id = me
  order by now_r.rank;
end;
$$;

-- Challenge someone. Enforces: no self, no blocks, one live rivalry per pair, and for non-friends
-- both must be shown on Everyone and the caller may have at most 3 pending stranger challenges.
create function public.create_rivalry(opponent uuid, length_days int) returns uuid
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
  if exists (select 1 from public.rivalries r
             where r.status in ('pending', 'active')
               and (r.challenger_id, r.opponent_id) in ((me, opponent), (opponent, me))) then
    raise exception 'already_live' using errcode = '23505';
  end if;
  if not private.are_friends(me, opponent) then
    if not exists (select 1 from public.profile_private where id = me and show_on_everyone)
       or not exists (select 1 from public.profile_private where id = opponent and show_on_everyone) then
      raise exception 'not_on_everyone' using errcode = '42501';
    end if;
    -- Serialize this caller's stranger challenges so two at once can't both pass the cap.
    perform pg_advisory_xact_lock(hashtext('stranger_challenges'), hashtext(me::text));
    if (select count(*) from public.rivalries r
        where r.challenger_id = me and r.status = 'pending'
          and not private.are_friends(me, r.opponent_id)) >= 3 then
      raise exception 'stranger_cap' using errcode = '42501';
    end if;
  end if;

  insert into public.rivalries (challenger_id, opponent_id, days)
  values (me, opponent, length_days)
  returning id into new_id;
  return new_id;
exception
  when unique_violation then
    raise exception 'already_live' using errcode = '23505';
end;
$$;

-- The opponent accepts (the clock starts now) or declines. The challenger can cancel while pending.
create function public.respond_rivalry(rivalry uuid, accept boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  r public.rivalries;
begin
  select * into r from public.rivalries where id = rivalry and status = 'pending' for update;
  if not found or me not in (r.challenger_id, r.opponent_id) then
    raise exception 'no_challenge' using errcode = 'P0002';
  end if;
  if accept then
    if me <> r.opponent_id then
      raise exception 'not_opponent' using errcode = '42501';
    end if;
    update public.rivalries
    set status = 'active', starts_at = now(), ends_at = now() + make_interval(days => r.days)
    where id = rivalry;
  else
    delete from public.rivalries where id = rivalry;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Rivalry scores and settlement (server only)
-- ---------------------------------------------------------------------------

create function private.points_between(who uuid, from_at timestamptz, to_at timestamptz) returns int
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(v.points), 0)::int from public.visits v
  where v.user_id = who and v.status = 'counted' and v.created_at >= from_at and v.created_at < to_at;
$$;

-- Keep live head-to-head scores current whenever a visit is added, held, released or removed.
create function private.refresh_rivalry_points() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  who uuid := coalesce(new.user_id, old.user_id);
begin
  update public.rivalries r
  set challenger_points = private.points_between(r.challenger_id, r.starts_at, r.ends_at),
      opponent_points = private.points_between(r.opponent_id, r.starts_at, r.ends_at)
  where r.status = 'active' and who in (r.challenger_id, r.opponent_id);
  return null;
end;
$$;

create trigger visits_refresh_rivalries
after insert or update of status, points or delete on public.visits
for each row execute function private.refresh_rivalry_points();

-- Close every rivalry whose clock ran out: final scores, the winner (a tie has none), and a feed
-- post when the two are friends. Power Day multipliers are read from these rows by submit-receipt.
create function private.settle_rivalries() returns int
language plpgsql security definer set search_path = '' as $$
declare
  r public.rivalries;
  c int;
  o int;
  n int := 0;
begin
  for r in
    select * from public.rivalries where status = 'active' and ends_at <= now() for update skip locked
  loop
    c := private.points_between(r.challenger_id, r.starts_at, r.ends_at);
    o := private.points_between(r.opponent_id, r.starts_at, r.ends_at);
    update public.rivalries
    set status = 'done', challenger_points = c, opponent_points = o,
        winner_id = case when c > o then r.challenger_id when o > c then r.opponent_id end
    where id = r.id;
    if private.are_friends(r.challenger_id, r.opponent_id) then
      insert into public.feed_posts (user_id, kind, rivalry_id, created_at)
      values (case when o > c then r.opponent_id else r.challenger_id end, 'rivalry_result', r.id, r.ends_at);
    end if;
    n := n + 1;
  end loop;
  return n;
end;
$$;

revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function private.are_friends(uuid, uuid), private.is_blocked(uuid, uuid),
  private.can_see(uuid, uuid) to authenticated;
grant execute on all functions in schema private to service_role;

-- Only signed-in users may call the app functions.
revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated, service_role;

-- New functions and tables default to closed for anon.
alter default privileges in schema public revoke execute on functions from public, anon;
alter default privileges in schema public revoke all on tables from anon;

-- ---------------------------------------------------------------------------
-- Realtime: the feed updates live.
-- ---------------------------------------------------------------------------

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.feed_posts;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Scheduled jobs. Rivalries end on the hour they were accepted, so settle hourly.
-- ---------------------------------------------------------------------------

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('settle-rivalries', '5 * * * *', 'select private.settle_rivalries()');
  end if;
end;
$$;
