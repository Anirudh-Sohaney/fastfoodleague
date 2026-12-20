-- Badge award rules. Runs as the server (superuser), the only writer of visits and badges.
begin;
set constraints all immediate; -- fire the deferred badge checks after each statement
create function pg_temp.ok(ok boolean, label text) returns void language plpgsql as $$
begin if ok is distinct from true then raise exception 'badge assertion failed: %', label; end if; end $$;
create function pg_temp.has(who int, badge text) returns boolean language sql as $$
  select exists (select 1 from public.user_badges b
    where b.user_id = ('b0000000-0000-0000-0000-00000000000' || who)::uuid and b.badge_id = badge
      and (b.expires_at is null or b.expires_at > now())) $$;
create function pg_temp.uid(who int) returns uuid language sql as $$
  select ('b0000000-0000-0000-0000-00000000000' || who)::uuid $$;
-- One counted visit (or another status) with its real total, `days_ago` days back.
create function pg_temp.visit(who int, chain text, cents int, days_ago numeric default 0,
  st public.visit_status default 'counted') returns uuid language plpgsql as $$
declare v uuid;
begin
  insert into public.visits (user_id, chain, purchased_at, points, status, created_at)
  values (pg_temp.uid(who), chain, now() - days_ago * interval '1 day', least(cents, 3000) / 100, st,
          now() - days_ago * interval '1 day')
  returning id into v;
  insert into public.visit_details (visit_id, user_id, total_cents) values (v, pg_temp.uid(who), cents);
  return v;
end $$;

insert into auth.users (id) select pg_temp.uid(n) from generate_series(1, 4) n;
insert into public.profiles (id, username, first_name) select pg_temp.uid(n), 'badge' || n, 'B' || n from generate_series(1, 4) n;
insert into public.profile_private (id) select pg_temp.uid(n) from generate_series(1, 4) n;

-- Big Spender: the real total counts, not the capped points; held visits don't.
select pg_temp.visit(1, 'McDonalds', 2999);
select pg_temp.ok(not pg_temp.has(1, 'big-spender'), '$29.99 is not Big Spender');
select pg_temp.visit(1, 'Wendys', 4500, 0, 'held');
select pg_temp.ok(not pg_temp.has(1, 'big-spender'), 'held $45 order does not count');
select pg_temp.visit(1, 'Wendys', 3000);
select pg_temp.ok(pg_temp.has(1, 'big-spender'), '$30.00 earns Big Spender');
select pg_temp.ok((select count(*) = 1 from public.feed_posts where user_id = pg_temp.uid(1) and badge_id = 'big-spender'), 'one feed post');
select pg_temp.ok((select count(*) = 1 from public.notifications where recipient_id = pg_temp.uid(1) and subject_id = 'big-spender'), 'one notification');
select pg_temp.visit(1, 'Wendys', 3500);
select pg_temp.ok((select count(*) = 1 from public.feed_posts where user_id = pg_temp.uid(1) and badge_id = 'big-spender'), 'no repeat post');

-- Baja Blast Addict: 5 Taco Bell runs inside 7 days, any spelling; spread out doesn't count.
select pg_temp.visit(2, 'Taco Bell', 500, d) from unnest(array[0, 2, 4, 6.5]) d;
select pg_temp.visit(2, 'Taco Bell', 500, 8);
select pg_temp.ok(not pg_temp.has(2, 'baja-blast-addict'), '4 in 7 days plus 1 older is not enough');
select pg_temp.visit(2, 'TACO BELL #0417', 500, 1);
select pg_temp.ok(pg_temp.has(2, 'baja-blast-addict'), '5 Taco Bell runs in 7 days');

-- Loyal Soldier: 10 runs at one chain, spellings merged.
select pg_temp.visit(3, case when n % 2 = 0 then 'Chick-fil-A' else 'chick fil a #22' end, 800, n * 0.1) from generate_series(1, 9) n;
select pg_temp.ok(not pg_temp.has(3, 'loyal-soldier'), '9 runs at one chain');
select pg_temp.visit(3, 'CHICKFILA', 800);
select pg_temp.ok(pg_temp.has(3, 'loyal-soldier'), '10 runs at one chain');

-- The Tourist: 10 different chains; respellings don't count twice.
select pg_temp.visit(4, c, 600) from unnest(array['McDonalds', 'McDonald''s', 'Taco Bell', 'KFC', 'Subway', 'Sonic',
  'Popeyes', 'Arbys', 'Dairy Queen']) c;
select pg_temp.ok(not pg_temp.has(4, 'the-tourist'), '8 distinct chains (one respelled)');
select pg_temp.visit(4, 'Five Guys', 600);
select pg_temp.ok(not pg_temp.has(4, 'the-tourist'), '9 distinct chains');
select pg_temp.visit(4, 'Pizza Hut', 600);
select pg_temp.ok(pg_temp.has(4, 'the-tourist'), '10 distinct chains');

-- Drive-Thru Demon. Points so far: 1 has 89, 2 has 30, 3 has 80, 4 has 60. Nobody has friends yet.
select pg_temp.ok(not exists (select 1 from public.user_badges where badge_id = 'drive-thru-demon'), 'no demon without friends');
insert into public.friendships (requester_id, addressee_id, status) values (pg_temp.uid(1), pg_temp.uid(2), 'accepted');
select pg_temp.ok(pg_temp.has(1, 'drive-thru-demon') and not pg_temp.has(2, 'drive-thru-demon'), '1 tops a board of 1 and 2');
insert into public.friendships (requester_id, addressee_id, status) values (pg_temp.uid(2), pg_temp.uid(3), 'accepted');
select pg_temp.ok(pg_temp.has(3, 'drive-thru-demon') and not pg_temp.has(2, 'drive-thru-demon'), 'each player is judged on their own board');
update public.profiles set title_badge_id = 'drive-thru-demon' where id = pg_temp.uid(1);
-- 2 logs 90 points and passes everyone on both boards.
select pg_temp.visit(2, 'Sonic', 3000) from generate_series(1, 3);
select pg_temp.ok(pg_temp.has(2, 'drive-thru-demon'), 'passing takes the demon');
select pg_temp.ok(not pg_temp.has(1, 'drive-thru-demon') and not pg_temp.has(3, 'drive-thru-demon'), 'the passed players lose it');
select pg_temp.ok((select title_badge_id is null from public.profiles where id = pg_temp.uid(1)), 'losing the demon clears that title');
-- 1 retakes it: the old row comes back with a new feed post and notification.
select pg_temp.visit(1, 'Sonic', 3000) from generate_series(1, 2);
select pg_temp.ok(pg_temp.has(1, 'drive-thru-demon'), '1 retakes the demon on their board');
select pg_temp.ok((select count(*) = 2 from public.feed_posts where user_id = pg_temp.uid(1) and badge_id = 'drive-thru-demon'), 'retaking posts again');
-- Unfriending leaves 1 alone on their board.
delete from public.friendships where least(requester_id, addressee_id) = pg_temp.uid(1);
select pg_temp.ok(not pg_temp.has(1, 'drive-thru-demon'), 'no board, no demon');
-- Scoring off (3 strikes) takes a player off every board.
update public.profile_private set scoring_enabled = false where id = pg_temp.uid(2);
select pg_temp.ok(not pg_temp.has(2, 'drive-thru-demon'), 'scoring off loses the demon');
select pg_temp.ok(not pg_temp.has(3, 'drive-thru-demon'), 'and leaves 3 alone on their board');
-- Permanent badges stay when the visit that earned them is removed.
update public.visits set status = 'removed' where user_id = pg_temp.uid(4) and chain = 'Pizza Hut';
select pg_temp.ok(pg_temp.has(4, 'the-tourist'), 'permanent badges stay');
rollback;
