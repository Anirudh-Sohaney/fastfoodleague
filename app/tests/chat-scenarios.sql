-- Friends chat and reactions (docs/PRD.md, section 6). Runs after every migration on PG17.
begin;
create function public.chat_ok(ok boolean, label text) returns void language plpgsql as $$
begin if ok is distinct from true then raise exception 'chat assertion failed: %', label; end if; end $$;
-- Expect `stmt` to fail with `code` (the exception message, or the SQLSTATE for privilege errors).
create function public.chat_fails(stmt text, code text) returns boolean language plpgsql as $$
begin execute stmt; return false; exception when others then return sqlerrm = code or sqlstate = code; end $$;
grant execute on function public.chat_ok(boolean, text), public.chat_fails(text, text) to authenticated;

insert into auth.users(id) values
 ('c0000000-0000-0000-0000-000000000001'),('c0000000-0000-0000-0000-000000000002'),
 ('c0000000-0000-0000-0000-000000000003'),('c0000000-0000-0000-0000-000000000004');
insert into public.profiles(id,username,first_name)
  select id,'chat'||right(id::text,1),'Chat'||right(id::text,1) from auth.users where id::text like 'c%';
insert into public.profile_private(id) select id from auth.users where id::text like 'c%';
update public.profile_private set show_on_everyone=false where id='c0000000-0000-0000-0000-000000000004';
-- 1 and 2 are friends; 3 is a stranger to both.
insert into public.friendships(requester_id,addressee_id,status)
  values('c0000000-0000-0000-0000-000000000001','c0000000-0000-0000-0000-000000000002','accepted');
-- send-message writes as the service role.
insert into public.messages(id,sender_id,recipient_id,body,created_at) values
 ('d0000000-0000-0000-0000-000000000001','c0000000-0000-0000-0000-000000000001','c0000000-0000-0000-0000-000000000002','first',now()-interval '2 minutes'),
 ('d0000000-0000-0000-0000-000000000002','c0000000-0000-0000-0000-000000000001','c0000000-0000-0000-0000-000000000002','second',now()-interval '1 minute'),
 ('d0000000-0000-0000-0000-000000000003','c0000000-0000-0000-0000-000000000002','c0000000-0000-0000-0000-000000000001','reply',now()),
 ('d0000000-0000-0000-0000-000000000004','c0000000-0000-0000-0000-000000000001','c0000000-0000-0000-0000-000000000002','too old',now()-interval '31 days'),
 ('d0000000-0000-0000-0000-000000000005','c0000000-0000-0000-0000-000000000003','c0000000-0000-0000-0000-000000000001','from a stranger',now());

set role authenticated;
set request.jwt.claim.sub='c0000000-0000-0000-0000-000000000002';
select public.chat_ok((select count(*)=3 from public.messages),'friends read the last 30 days of their own chat');
select public.chat_ok((select count(*)=1 from public.chat_list()),'one conversation');
select public.chat_ok((select last_body='reply' and last_from_me and unread=2 from public.chat_list()),'latest line and unread count');
select public.chat_ok(public.chat_fails($$insert into public.messages(sender_id,recipient_id,body)
  values('c0000000-0000-0000-0000-000000000002','c0000000-0000-0000-0000-000000000001','direct')$$,'42501'),
  'the app cannot write messages');
select public.chat_ok(public.chat_fails($$update public.messages set body='edited'$$,'42501'),'the app cannot edit messages');
select public.mark_chat_read('c0000000-0000-0000-0000-000000000001');
select public.chat_ok((select unread=0 from public.chat_list()),'opening the chat marks it read');

-- Reports copy the reported message; only a message the target sent the reporter.
insert into public.reports(target_user_id,message_id,reason)
  values('c0000000-0000-0000-0000-000000000001','d0000000-0000-0000-0000-000000000001','Mean or harassing');
select public.chat_ok(public.chat_fails($$insert into public.reports(target_user_id,message_id,reason)
  values('c0000000-0000-0000-0000-000000000001','d0000000-0000-0000-0000-000000000003','Mean or harassing')$$,'not_found'),
  'cannot report your own message as theirs');
select public.chat_ok(public.chat_fails($$insert into public.reports(target_user_id,message_id,message_text,reason)
  values('c0000000-0000-0000-0000-000000000001','d0000000-0000-0000-0000-000000000002','made up','Mean or harassing')$$,'42501'),
  'the app cannot write the copied text');

set request.jwt.claim.sub='c0000000-0000-0000-0000-000000000003';
select public.chat_ok((select count(*)=0 from public.messages),'strangers see no messages, even their own');
select public.chat_ok((select count(*)=0 from public.chat_list()),'no stranger conversations');

-- Reactions
select public.send_reaction('c0000000-0000-0000-0000-000000000001','coming');
select public.chat_ok(public.chat_fails($$select public.send_reaction('c0000000-0000-0000-0000-000000000001','legend')$$,'already_reacted'),
  'one reaction per player a day');
select public.chat_ok(public.chat_fails($$select public.send_reaction('c0000000-0000-0000-0000-000000000002','free text')$$,'bad_reaction'),
  'presets only');
select public.chat_ok(public.chat_fails($$select public.send_reaction('c0000000-0000-0000-0000-000000000003','gg')$$,'bad_reaction'),
  'unknown preset');
select public.chat_ok(public.chat_fails($$select public.send_reaction('c0000000-0000-0000-0000-000000000003','streak')$$,'not_found'),
  'not to yourself');
select public.chat_ok(public.chat_fails($$select public.send_reaction('c0000000-0000-0000-0000-000000000004','streak')$$,'not_found'),
  'not to players hidden from Everyone');
set request.jwt.claim.sub='c0000000-0000-0000-0000-000000000001';
select public.chat_ok((select count(*)=1 from jsonb_array_elements(public.list_notifications()) n
  where n->>'kind'='reaction' and n->>'text'='sent you “Coming for your spot”'),'reaction arrives as a notification');

-- Blocking hides the whole conversation from both people.
select public.block_user('c0000000-0000-0000-0000-000000000002');
select public.chat_ok((select count(*)=0 from public.messages),'blocker sees no messages');
select public.chat_ok((select count(*)=0 from public.chat_list()),'blocker has no conversation');
set request.jwt.claim.sub='c0000000-0000-0000-0000-000000000002';
select public.chat_ok((select count(*)=0 from public.messages),'blocked user sees no messages');
select public.chat_ok(public.chat_fails($$select public.send_reaction('c0000000-0000-0000-0000-000000000001','streak')$$,'not_found'),
  'no reactions across a block');
reset role;
select public.chat_ok((select message_text='first' from public.reports where message_id='d0000000-0000-0000-0000-000000000001'),
  'report keeps the message text');
rollback;
