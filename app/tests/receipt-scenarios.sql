-- Receipt recording rules. Runs as the server, the only caller of record_receipt.
begin;
set constraints all immediate;
create function pg_temp.ok(ok boolean, label text) returns void language plpgsql as $$
begin if ok is distinct from true then raise exception 'receipt assertion failed: %', label; end if; end $$;
create function pg_temp.uid(who int) returns uuid language sql as $$
  select ('c0000000-0000-0000-0000-00000000000' || who)::uuid $$;
-- Expect `stmt` to fail with `code` (the exception message).
create function pg_temp.fails(stmt text, code text) returns boolean language plpgsql as $$
begin execute stmt; return false; exception when others then return sqlerrm = code; end $$;
create function pg_temp.log(who int, chain text, cents int, store text default '0417',
  minutes_ago int default 30, ord text default null) returns jsonb language sql as $$
  select public.record_receipt(pg_temp.uid(who), chain, store, now() - minutes_ago * interval '1 minute',
    cents, coalesce(ord, (random() * 1e6)::int::text), pg_temp.uid(who) || '/r.jpg') $$;

insert into auth.users (id) select pg_temp.uid(n) from generate_series(1, 4) n;
insert into public.profiles (id, username, first_name) select pg_temp.uid(n), 'rcpt' || n, 'R' || n from generate_series(1, 4) n;
insert into public.profile_private (id) select pg_temp.uid(n) from generate_series(1, 4) n;

-- A counted receipt: capped points, feed post, read notification, score and streak.
select pg_temp.ok((pg_temp.log(1, 'TACO BELL #031245', 1247, '031245', 30, '4471'))->>'status' = 'counted', 'clean receipt counts');
select pg_temp.ok((select points = 12 and status = 'counted' and chain = 'Taco Bell' from public.visits where user_id = pg_temp.uid(1)), '$12.47 earns 12 points, chain canonical');
select pg_temp.ok((select count(*) = 1 from public.feed_posts where user_id = pg_temp.uid(1) and kind = 'logged'), 'feed post');
select pg_temp.ok((select read_at is not null and text = 'logged Taco Bell · $12.47 · +12 pts'
  from public.notifications where recipient_id = pg_temp.uid(1) and kind = 'logged'), 'owner notification, already read');
select pg_temp.ok((select total_points = 12 and streak_days = 1 from public.profiles where id = pg_temp.uid(1)), 'profile total and streak');
select pg_temp.ok((pg_temp.log(1, 'Five Guys', 6500))->>'points' = '30', '$65 counts as $30');

-- Exact reuse: the same receipt can't be claimed twice, by anyone.
select pg_temp.ok(pg_temp.fails($$select public.record_receipt(pg_temp.uid(2), 'Taco Bell', '031245',
  (select purchased_at from public.visits where user_id = pg_temp.uid(1) and chain = 'Taco Bell'), 1247, '4471', 'x')$$,
  'duplicate_receipt'), 'same receipt rejected for another user');

-- The pre-check before the confirm sheet agrees with record_receipt's fingerprint.
select set_config('request.jwt.claim.sub', pg_temp.uid(2)::text, true);
select pg_temp.ok(public.check_receipt('Taco Bell', '031245',
  (select purchased_at from public.visits where user_id = pg_temp.uid(1) and chain = 'Taco Bell'), 1247, '4471') = 'duplicate',
  'pre-check spots an already logged receipt');
select pg_temp.ok(public.check_receipt('Taco Bell', '031245', now(), 999, '1') is null, 'pre-check passes a new receipt');

-- Field rules.
select pg_temp.ok(pg_temp.fails($$select pg_temp.log(2, 'Joe''s Diner', 900)$$, 'invalid_receipt'), 'unsupported chain');
select pg_temp.ok(pg_temp.fails($$select pg_temp.log(2, 'Sonic', 900, '1', 49 * 60)$$, 'invalid_receipt'), 'older than 48 hours');
select pg_temp.ok(pg_temp.fails($$select pg_temp.log(2, 'Sonic', 900, '1', -30)$$, 'invalid_receipt'), 'in the future');
select pg_temp.ok(pg_temp.fails($$select pg_temp.log(2, 'Sonic', 99)$$, 'invalid_receipt'), 'under $1');

-- Shared receipt: another user at the same store within a minute is held, with 0 points.
select pg_temp.ok((pg_temp.log(2, 'Taco Bell', 1500, '031245', 30))->>'status' = 'held', 'shared receipt held');
select pg_temp.ok((select v.points = 0 and d.held_points = 15 and 'shared' = any (d.check_failures)
  from public.visits v join public.visit_details d on d.visit_id = v.id where v.user_id = pg_temp.uid(2)), 'held: 0 points, keeps what it would earn');
select pg_temp.ok((select count(*) = 0 from public.feed_posts where user_id = pg_temp.uid(2)), 'held visits get no feed post');
select pg_temp.ok((select text = 'logged Taco Bell · under review' from public.notifications where recipient_id = pg_temp.uid(2) and kind = 'logged'), 'held notification');

-- Review: releasing scores it and posts it.
select public.review_visit((select id from public.visits where user_id = pg_temp.uid(2)), true);
select pg_temp.ok((select points = 15 and status = 'counted' from public.visits where user_id = pg_temp.uid(2)), 'released visit scores');
select pg_temp.ok((select total_points = 15 from public.profiles where id = pg_temp.uid(2)), 'release updates the total');
select pg_temp.ok((select count(*) = 1 from public.feed_posts where user_id = pg_temp.uid(2)), 'release posts');

-- Strikes: removing visits strikes; 2 in 30 days hold new receipts; 3 turn scoring off.
select pg_temp.log(3, 'Subway', 800, '1', 30);
select pg_temp.log(3, 'Subway', 900, '1', 20);
select pg_temp.log(3, 'Subway', 1000, '1', 10);
select public.review_visit(id, false) from public.visits where user_id = pg_temp.uid(3) and points = 8;
select pg_temp.ok((select total_points = 19 from public.profiles where id = pg_temp.uid(3)), 'removing takes the points back');
select public.review_visit(id, false) from public.visits where user_id = pg_temp.uid(3) and points = 9;
select pg_temp.ok((pg_temp.log(3, 'Subway', 1100, '1', 5))->>'status' = 'held', 'two strikes hold new receipts');
select public.review_visit(id, false) from public.visits where user_id = pg_temp.uid(3) and points = 10;
select pg_temp.ok((select not scoring_enabled from public.profile_private where id = pg_temp.uid(3)), 'three strikes turn scoring off');

-- Power Day: the Central day after a decided rivalry, the winner gets 1.5x, the loser 0.75x.
insert into public.rivalries (challenger_id, opponent_id, status, days, starts_at, ends_at, winner_id)
values (pg_temp.uid(4), pg_temp.uid(1), 'done', 3, now() - interval '4 days',
        ((now() at time zone 'America/Chicago')::date::timestamp at time zone 'America/Chicago') - interval '1 hour',
        pg_temp.uid(4));
select pg_temp.ok((pg_temp.log(4, 'Wendys', 1247))->>'points' = '19', 'winner: $12.47 x 1.5 = 19');
select pg_temp.ok((pg_temp.log(1, 'Wendys', 1000, '2'))->>'points' = '8', 'loser: $10 x 0.75 = 7.5, rounds to 8');

-- Streaks lapse after a missed Central day.
-- Stand in for two days passing: the last visit day moves back, the streak is still stored.
update public.profiles set last_visit_day = last_visit_day - 2 where id = pg_temp.uid(4);
select pg_temp.ok((select streak_days = 1 from public.profiles where id = pg_temp.uid(4)), 'streak kept until the job runs');
select private.lapse_streaks();
select pg_temp.ok((select streak_days = 0 from public.profiles where id = pg_temp.uid(4)), 'streak lapses');

-- Capture tokens: signed-in users only, rate limited.
select set_config('request.jwt.claim.sub', pg_temp.uid(1)::text, true);
select pg_temp.ok((public.capture_token())->>'token' is not null, 'token issued');
select pg_temp.ok((select count(*) = 1 from public.capture_tokens where user_id = pg_temp.uid(1)), 'token stored');
select pg_temp.ok(public.receipt_multiplier() = 0.75, 'preview multiplier for the loser today');
-- Check 7: a photo within 6 bits of a recent one is held; a different photo counts.
create function pg_temp.photo(who int, ord text, hash bigint) returns jsonb language sql as $$
  select public.record_receipt(pg_temp.uid(who), 'Sonic', '77' || ord, now() - interval '20 minutes', 1000, ord,
    pg_temp.uid(who) || '/p.jpg', '{}', hash) $$;
select pg_temp.ok((pg_temp.photo(4, '1', 1234567890123))->>'status' = 'counted', 'first photo counts');
select pg_temp.ok((pg_temp.photo(4, '2', 1234567890123 # 7))->>'status' = 'held', '3 bits off: held');
select pg_temp.ok((select 'similar_photo' = any (d.check_failures) from public.visit_details d
  where d.order_number = '2' and d.user_id = pg_temp.uid(4)), 'similar_photo recorded');
select pg_temp.ok((pg_temp.photo(4, '3', ~1234567890123))->>'status' = 'counted', 'different photo counts');
select pg_temp.ok((select phash = ~1234567890123 from public.visit_details where order_number = '3' and user_id = pg_temp.uid(4)), 'hash kept');

-- Check 13: a friend's "Fake receipt" report holds the visit and takes its points back.
insert into public.friendships (requester_id, addressee_id, status) values (pg_temp.uid(1), pg_temp.uid(2), 'accepted');
create function pg_temp.report(reporter int, chain text, reason text default 'Fake receipt') returns void language sql as $$
  insert into public.reports (reporter_id, target_user_id, feed_post_id, reason)
  select pg_temp.uid($1), pg_temp.uid(1), f.id, $3
  from public.feed_posts f join public.visits v on v.id = f.visit_id
  where v.user_id = pg_temp.uid(1) and v.chain = $2 $$;
select pg_temp.report(2, 'Five Guys', 'Mean or harassing');
select pg_temp.ok((select status = 'counted' from public.visits where user_id = pg_temp.uid(1) and chain = 'Five Guys'), 'other report reasons hold nothing');
select pg_temp.report(4, 'Five Guys');
select pg_temp.ok((select status = 'counted' from public.visits where user_id = pg_temp.uid(1) and chain = 'Five Guys'), 'non-friend reports hold nothing');
select pg_temp.ok((select total_points from public.profiles where id = pg_temp.uid(1)) = 50, 'total before the report');
select pg_temp.report(2, 'Five Guys');
select pg_temp.ok((select v.status = 'held' and v.points = 0 and d.held_points = 30 and 'reported' = any (d.check_failures)
  from public.visits v join public.visit_details d on d.visit_id = v.id
  where v.user_id = pg_temp.uid(1) and v.chain = 'Five Guys'), 'reported visit held with its points kept for review');
select pg_temp.ok((select total_points from public.profiles where id = pg_temp.uid(1)) = 20, 'reported points come off the total');
select pg_temp.ok((select count(*) = 0 from public.feed_posts f join public.visits v on v.id = f.visit_id
  where v.user_id = pg_temp.uid(1) and v.chain = 'Five Guys'), 'reported visit leaves the feed');
select public.review_visit((select id from public.visits where user_id = pg_temp.uid(1) and chain = 'Five Guys'), true);
select pg_temp.ok((select total_points from public.profiles where id = pg_temp.uid(1)) = 50, 'release gives the points back');
rollback;
