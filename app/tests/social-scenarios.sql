begin;
create function public.assert_ok(ok boolean, label text) returns void language plpgsql as $$
begin if ok is distinct from true then raise exception 'assertion failed: %',label; end if; end $$;
grant execute on function public.assert_ok(boolean,text) to authenticated;
insert into auth.users(id) values
 ('00000000-0000-0000-0000-000000000001'),('00000000-0000-0000-0000-000000000002'),
 ('00000000-0000-0000-0000-000000000003'),('00000000-0000-0000-0000-000000000004');
insert into public.profiles(id,username,first_name) select id,'user'||right(id::text,1),'PrivateFirst'||right(id::text,1) from auth.users;
insert into public.profile_private(id) select id from auth.users;
insert into private.test_accounts(user_id) values('00000000-0000-0000-0000-000000000001');
set role authenticated;
set request.jwt.claim.sub='00000000-0000-0000-0000-000000000001';
select public.send_friend_request('00000000-0000-0000-0000-000000000002');
set request.jwt.claim.sub='00000000-0000-0000-0000-000000000002';
select public.assert_ok(jsonb_array_length(public.list_notifications())=1,'friend request notification');
select public.respond_friend_request('00000000-0000-0000-0000-000000000001',true);
set request.jwt.claim.sub='00000000-0000-0000-0000-000000000001';
select public.assert_ok(public.list_notifications()->0->>'text'='accepted your friend request','accept notification');
select public.assert_ok(jsonb_array_length(public.app_snapshot()->'profiles')=2,'snapshot self plus friend');
select public.assert_ok(jsonb_array_length(public.rival_candidates())=2,'stranger candidates');
select public.assert_ok((select bool_and(s.snap->'records' ? (c->>'id'))
  from (select public.app_snapshot() snap) s, lateral jsonb_array_elements(s.snap->'candidates') c),
  'all candidate records arrive with the snapshot');
select public.assert_ok((select count(*)=3 from public.search_users('user')),'search');
select public.create_rivalry('00000000-0000-0000-0000-000000000002',3);
select public.assert_ok((select reason='outgoing' from public.my_rivalry_lock()),'outgoing lock');
set request.jwt.claim.sub='00000000-0000-0000-0000-000000000002';
select public.respond_rivalry((select id from public.rivalries where status='pending'),true);
set request.jwt.claim.sub='00000000-0000-0000-0000-000000000001';
select public.assert_ok((select reason='active' from public.my_rivalry_lock()),'active lock');
select public.forfeit_rivalry((select id from public.rivalries where status='active'));
select public.assert_ok((select reason='cooldown' from public.my_rivalry_lock()),'forfeit cooldown');
select public.assert_ok(jsonb_array_length(public.block_feed())=1,'forfeit feed');
select public.assert_ok((select count(*)=3 from public.notifications),'accept, challenge accept and ending notifications');
select public.dev_skip_rivalry_wait();
select public.assert_ok((select count(*)=0 from public.my_rivalry_lock()),'test skip');
select public.create_rivalry('00000000-0000-0000-0000-000000000003',7);
select public.respond_rivalry((select id from public.rivalries where status='pending'),false);
select public.assert_ok((select count(*)=0 from public.rivalries where status='pending'),'cancel');
reset role;
insert into public.visits(id,user_id,chain,purchased_at,points,status,created_at) values
 ('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000001','McD',now(),12,'counted',now()-interval '1 day'),
 ('10000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000002','MCDONALDS #99',now(),20,'counted',now()-interval '2 days'),
 ('10000000-0000-0000-0000-000000000003','00000000-0000-0000-0000-000000000003','Taco Bell',now(),10,'counted',now()),
 ('10000000-0000-0000-0000-000000000004','00000000-0000-0000-0000-000000000002','KFC',now(),10,'counted',now()-interval '7 days'),
 ('10000000-0000-0000-0000-000000000005','00000000-0000-0000-0000-000000000002','Subway',now(),0,'held',now());
insert into public.visit_details(visit_id,user_id,total_cents,store_number)
 select id,user_id,9999,'SECRET_STORE' from public.visits;
insert into public.feed_posts(user_id,kind,visit_id,created_at) select user_id,'logged',id,created_at from public.visits;
insert into public.user_badges(user_id,badge_id) values('00000000-0000-0000-0000-000000000001','big-spender');
insert into public.feed_posts(user_id,kind,badge_id) values('00000000-0000-0000-0000-000000000001','badge','big-spender');
set role authenticated;
set request.jwt.claim.sub='00000000-0000-0000-0000-000000000001';
select public.assert_ok(jsonb_array_length(public.block_feed())=4,'only counted self/friend recent plus badge and result');
select public.assert_ok((select count(*)=1 from public.discovered_shops),'canonical chain dedup');
select public.assert_ok((public.board_view('everyone','all')->>'toPass')::int=19,'gap from visible predecessor');
reset role;
do $$ declare before_refresh bigint := currval('public.discovered_shops_discovery_order_seq');
begin
  perform public.block_feed();
  perform public.assert_ok(currval('public.discovered_shops_discovery_order_seq')=before_refresh,
    'refresh does not allocate new lots for known shops');
end $$;
set role authenticated;
select public.assert_ok(public.block_feed()::text not like '%SECRET_STORE%' and public.block_feed()::text not like '%total_cents%','feed excludes sensitive fields');
select public.assert_ok((select count(*)=0 from public.visit_details where user_id<>'00000000-0000-0000-0000-000000000001'),'private spend RLS');
select public.assert_ok((select count(*)=1 from public.profile_stats('00000000-0000-0000-0000-000000000002')),'friend aggregate spend');
select public.assert_ok((select count(*)=0 from public.profile_stats('00000000-0000-0000-0000-000000000003')),'stranger no aggregate spend');
select public.set_title('big-spender');
select public.assert_ok((select title_badge_id='big-spender' from public.profiles where id=auth.uid()),'earned title');
select public.mark_notifications_read(array(select id from public.notifications));
select public.assert_ok(not exists(select 1 from public.notifications where read_at is null),'read notifications');
select public.assert_ok(not (public.board_view('everyone','all')->'rows'->0 ? 'first_name'),'everyone public-only');
select public.remove_friend('00000000-0000-0000-0000-000000000002');
select public.assert_ok((select count(*)=1 from public.discovered_shops),'shops survive unfriend');
select public.assert_ok(jsonb_array_length(public.block_feed())=2,'unfriend hides visits and result');
select public.block_user('00000000-0000-0000-0000-000000000002');
select public.assert_ok((select count(*)=1 from public.blocked_users()),'blocked listing');
select public.assert_ok((select count(*)=0 from public.public_cards(array['00000000-0000-0000-0000-000000000002'::uuid])),'outgoing block public card');
set request.jwt.claim.sub='00000000-0000-0000-0000-000000000002';
select public.assert_ok((select count(*)=0 from public.discovered_shops),'other user discovery RLS');
select public.assert_ok(not exists(select 1 from public.notifications where actor_id='00000000-0000-0000-0000-000000000001'),'incoming block notification RLS');
select public.assert_ok((select count(*)=0 from public.public_cards(array['00000000-0000-0000-0000-000000000001'::uuid])),'incoming block public card');
select public.assert_ok((select count(*)=0 from public.feed_posts where user_id='00000000-0000-0000-0000-000000000001'),'incoming block feed RLS');
set request.jwt.claim.sub='00000000-0000-0000-0000-000000000001';
select public.unblock_user('00000000-0000-0000-0000-000000000002');
reset role;
-- Non-friend participant in a friend's result gets a public card only.
insert into public.friendships(requester_id,addressee_id,status) values('00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000002','accepted');
insert into public.rivalries(id,challenger_id,opponent_id,status,days,starts_at,ends_at,winner_id) values
 ('20000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000003','done',3,now()-interval '3 days',now(),'00000000-0000-0000-0000-000000000002');
insert into public.feed_posts(user_id,kind,rivalry_id) values('00000000-0000-0000-0000-000000000002','rivalry_result','20000000-0000-0000-0000-000000000001');
set role authenticated;
select public.assert_ok(public.block_feed()::text not like '%PrivateFirst3%','nonfriend rival no first name');
select public.assert_ok(public.block_feed()::text like '%user3%','nonfriend rival public card present');
select public.block_user('00000000-0000-0000-0000-000000000003');
select public.assert_ok(public.block_feed()::text not like '%user3%','blocking result participant hides entire post');
reset role;
select public.assert_ok((select count(*)=7 from public.feed_posts where kind<>'badge'),'history never deleted');
-- Authorization: no client writes to server-owned tables or private functions.
select public.assert_ok(not has_table_privilege('authenticated','public.discovered_shops','INSERT'),'discovery writes denied');
select public.assert_ok(not has_table_privilege('authenticated','public.notifications','INSERT'),'notification writes denied');
select public.assert_ok(not has_function_privilege('anon','public.app_snapshot()','EXECUTE'),'anonymous snapshot denied');
select public.assert_ok(not has_function_privilege('authenticated','private.social_notifications()','EXECUTE'),'private trigger callable only by server');

-- Read only the rolling notification window, and never mark another recipient or old history read.
insert into public.notifications(id,recipient_id,actor_id,kind,subject_id,text,created_at) values
 ('30000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000004','rivalry','old','old',now()-interval '7 days'),
 ('30000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000004','00000000-0000-0000-0000-000000000001','rivalry','other','other',now()),
 ('30000000-0000-0000-0000-000000000003','00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000004','rivalry','new','new',now());
set role authenticated;
select public.assert_ok(not exists(select 1 from jsonb_array_elements(public.list_notifications()) j where j->>'text'='old'),'notification cutoff exact boundary');
select public.assert_ok(public.list_notifications()::text not like '%PrivateFirst4%','stranger notification public actor');
select public.assert_ok(not exists(select 1 from public.notifications where recipient_id<>auth.uid()),'notification recipient RLS');
select public.mark_notifications_read(array['30000000-0000-0000-0000-000000000001'::uuid,'30000000-0000-0000-0000-000000000002'::uuid,'30000000-0000-0000-0000-000000000003'::uuid]);
do $$ begin
  begin perform public.set_title('the-tourist'); raise exception 'unearned title accepted'; exception when insufficient_privilege then null; end;
  begin perform private.settle_rivalries(); raise exception 'private function callable'; exception when insufficient_privilege then null; end;
end $$;
reset role;
select public.assert_ok((select bool_and(read_at is null) from public.notifications where id in('30000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000002')),'mark read isolates recipient and cutoff');
select public.assert_ok((select read_at is not null from public.notifications where id='30000000-0000-0000-0000-000000000003'),'mark recent read');
-- Hourly settlement fires ending notifications for both nonfriend participants without a feed post.
insert into public.rivalries(id,challenger_id,opponent_id,status,days,starts_at,ends_at) values
 ('20000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000003','00000000-0000-0000-0000-000000000004','active',3,now()-interval '4 days',now()-interval '1 day');
select private.settle_rivalries();
select public.assert_ok((select count(*)=2 from public.notifications where subject_id='20000000-0000-0000-0000-000000000002' and text='tied your rivalry'),'normal ending notifications');
select public.assert_ok(not exists(select 1 from public.feed_posts where rivalry_id='20000000-0000-0000-0000-000000000002'),'nonfriend rivalry no feed');
-- Check the predecessor gap for an own row outside the first hundred.
insert into auth.users(id) select ('40000000-0000-0000-0000-'||lpad(n::text,12,'0'))::uuid from generate_series(1,105) n;
insert into public.profiles(id,username,first_name) select id,'extra'||right(id::text,6),'Extra'
  from auth.users where id::text like '40000000-%';
insert into public.profile_private(id) select id from auth.users where id::text like '40000000-%';
insert into public.visits(user_id,chain,purchased_at,points,status) select id,'KFC',now(),200,'counted'
  from auth.users where id::text like '40000000-%';
set role authenticated;
select public.assert_ok((public.board_view('everyone','all')#>>'{me,rank}')::int>100,'own row outside top hundred');
select public.assert_ok(jsonb_array_length(public.board_view('everyone','all')->'rows')=101,'top hundred plus own');
select public.assert_ok((public.board_view('everyone','all')->>'toPass')::int=19,'gap uses immediate predecessor outside top hundred');
select public.assert_ok((select count(*)=0 from public.public_cards(array['00000000-0000-0000-0000-000000000003'::uuid])),'blocks survive board adapters');
select public.set_title(null);
select public.assert_ok((select title_badge_id is null from public.profiles where id=auth.uid()),'clear title');
reset role;
-- Sign-up refuses emails that already have a finished account, ignoring case and spaces.
update auth.users set email='Taken@Example.com' where id='00000000-0000-0000-0000-000000000001';
insert into auth.users(id,email) values ('50000000-0000-0000-0000-000000000001','unfinished@example.com');
set role anon;
select public.assert_ok(public.account_exists(' taken@example.COM '),'finished account exists');
select public.assert_ok(not public.account_exists('unfinished@example.com'),'account without profile can resume sign-up');
select public.assert_ok(not public.account_exists('new@example.com'),'unknown email is free');
reset role;
rollback;
