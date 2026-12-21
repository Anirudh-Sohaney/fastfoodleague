-- Friends chat and Everyone reactions. See docs/PRD.md (section 6, Friends chat and Reactions).
--   * Only the send-message Edge Function (service role) writes messages, after its filters.
--   * Friends read their conversation only while they're friends, and only the last 30 days.
--   * A reported message is copied into the report so it outlives the 30-day expiry.

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references public.profiles (id) on delete cascade,
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 300),
  created_at timestamptz not null default now(),
  read_at timestamptz,
  check (sender_id <> recipient_id)
);
create index messages_pair_created on public.messages
  (least(sender_id, recipient_id), greatest(sender_id, recipient_id), created_at desc);
create index messages_recipient_unread on public.messages (recipient_id, sender_id) where read_at is null;
create index messages_sender_created on public.messages (sender_id, created_at desc);
create index messages_created on public.messages (created_at);

-- One row per refused message: which step refused it and the AI categories, never the text.
create table public.message_rejections (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references public.profiles (id) on delete cascade,
  recipient_id uuid references public.profiles (id) on delete cascade,
  step text not null check (step in ('slur', 'contact', 'ai')),
  categories text[] not null default '{}',
  created_at timestamptz not null default now()
);
create index message_rejections_sender_created on public.message_rejections (sender_id, created_at desc);
create index message_rejections_created on public.message_rejections (created_at);

alter table public.messages enable row level security;
alter table public.message_rejections enable row level security;
revoke all on public.messages, public.message_rejections from public, anon, authenticated;
grant select on public.messages to authenticated;
grant all on public.messages, public.message_rejections to service_role;

-- Unfriending or blocking hides the whole conversation from both people at once.
create policy "messages: both people while friends, last 30 days" on public.messages
  for select to authenticated
  using ((select auth.uid()) in (sender_id, recipient_id)
         and private.are_friends(sender_id, recipient_id)
         and created_at > now() - interval '30 days');
-- No select policy on message_rejections: admin only.

-- ---------------------------------------------------------------------------
-- Reporting a message
-- ---------------------------------------------------------------------------

alter table public.reports
  add column message_id uuid references public.messages (id) on delete set null,
  add column message_text text;
grant insert (message_id) on public.reports to authenticated;

-- The reporter can only report a message the target sent them, and the text is copied by the
-- server (never taken from the client).
create function private.copy_reported_message() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.message_text := null;
  if new.message_id is null then return new; end if;
  select m.body into new.message_text from public.messages m
  where m.id = new.message_id and m.sender_id = new.target_user_id and m.recipient_id = new.reporter_id;
  if not found then raise exception 'not_found'; end if;
  return new;
end;
$$;
create trigger reports_copy_message before insert on public.reports
  for each row execute function private.copy_reported_message();

-- ---------------------------------------------------------------------------
-- Chat RPCs
-- ---------------------------------------------------------------------------

-- Latest message and unread count for each friend you've talked to in the last 30 days.
create function public.chat_list()
returns table (friend_id uuid, last_body text, last_at timestamptz, last_from_me boolean, unread int)
language sql stable security definer set search_path = '' as $$
  with mine as (
    select m.body, m.created_at, m.sender_id, m.recipient_id, m.read_at,
           case when m.sender_id = (select auth.uid()) then m.recipient_id else m.sender_id end as other
    from public.messages m
    where (select auth.uid()) in (m.sender_id, m.recipient_id)
      and m.created_at > now() - interval '30 days'
  ), latest as (
    select distinct on (x.other) x.other, x.body, x.created_at, x.sender_id = (select auth.uid()) as from_me
    from mine x
    where private.are_friends((select auth.uid()), x.other)
    order by x.other, x.created_at desc
  )
  select l.other, l.body, l.created_at, l.from_me,
         (select count(*)::int from mine u
          where u.other = l.other and u.recipient_id = (select auth.uid()) and u.read_at is null)
  from latest l
  order by l.created_at desc;
$$;

create function public.mark_chat_read(other uuid) returns void
language sql security definer set search_path = '' as $$
  update public.messages set read_at = now()
  where recipient_id = (select auth.uid()) and sender_id = other and read_at is null;
$$;

-- ---------------------------------------------------------------------------
-- Reactions: preset lines for players on Everyone, delivered as notifications
-- ---------------------------------------------------------------------------

alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check
  check (kind in ('friend_request', 'rivalry', 'badge', 'logged', 'reaction'));
create index notifications_reactions on public.notifications (actor_id, created_at) where kind = 'reaction';

create function public.send_reaction(target uuid, reaction text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  line text := case reaction
    when 'streak' then 'Nice streak'
    when 'coming' then 'Coming for your spot'
    when 'grind' then 'Respect the grind'
    when 'legend' then 'Absolute legend'
    when 'salad' then 'Eat a vegetable'
  end;
  today timestamptz := private.central_day_start(now());
begin
  if me is null then raise exception 'not_signed_in'; end if;
  if line is null then raise exception 'bad_reaction'; end if;
  -- Anyone you could see on Everyone, or a friend. Blocked pairs and hidden players look missing.
  if target is null or target = me or private.is_blocked(me, target)
     or not (private.are_friends(me, target)
             or exists (select 1 from public.profile_private pp
                        where pp.id = target and pp.show_on_everyone and pp.scoring_enabled)) then
    raise exception 'not_found';
  end if;
  if exists (select 1 from public.notifications n
             where n.kind = 'reaction' and n.actor_id = me and n.recipient_id = target and n.created_at >= today) then
    raise exception 'already_reacted';
  end if;
  if (select count(*) from public.notifications n
      where n.kind = 'reaction' and n.actor_id = me and n.created_at >= today) >= 20 then
    raise exception 'reaction_limit';
  end if;
  insert into public.notifications (recipient_id, kind, actor_id, subject_id, text)
  values (target, 'reaction', me, reaction, 'sent you “' || line || '”');
end;
$$;

revoke execute on function private.copy_reported_message() from public, anon, authenticated;
grant execute on function private.copy_reported_message() to service_role;
revoke execute on function public.chat_list(), public.mark_chat_read(uuid), public.send_reaction(uuid, text)
  from public, anon;
grant execute on function public.chat_list(), public.mark_chat_read(uuid), public.send_reaction(uuid, text)
  to authenticated, service_role;

do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.messages;
  end if;
end $$;
