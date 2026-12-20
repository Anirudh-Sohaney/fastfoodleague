-- Preserve the existing RPC signatures, grants and authorization predicates.
-- The pair expression index and addressee index cannot serve requester-only lookups.
create index friendships_requester on public.friendships(requester_id);
create index rivalries_done_winner on public.rivalries(winner_id) where status='done';
create index visit_details_pending_photo on public.visit_details(visit_id) where photo_path is not null;

create or replace function public.block_feed() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  result jsonb;
  authors uuid[];
begin
  if me is null then raise exception 'authentication_required' using errcode = '42501'; end if;
  -- Bound the seven-day scan by author using feed_posts_user_created.
  select array_agg(id) into authors from (
    select me as id
    union all
    select case when requester_id=me then addressee_id else requester_id end
    from public.friendships where status='accepted' and me in (requester_id,addressee_id)
  ) a;
  select coalesce(jsonb_agg(x.post order by x.created_at desc, x.id), '[]') into result
  from (
    select f.id, f.created_at,
      jsonb_build_object('id', f.id, 'kind', f.kind, 'userId', f.user_id,
        'author', jsonb_build_object('id',p.id,'username',p.username,'firstName',p.first_name,'avatarTone',p.avatar_tone),
        'createdAt',f.created_at) ||
      case f.kind
        when 'logged' then jsonb_build_object('chain',ci.display,'points',v.points)
        when 'badge' then jsonb_build_object('badgeName',b.name,'reason',b.description)
        else jsonb_build_object('winnerId',coalesce(r.winner_id,r.challenger_id),
          'loserId',case when r.winner_id = r.opponent_id then r.challenger_id else r.opponent_id end,
          'winnerPoints',case when r.winner_id = r.opponent_id then r.opponent_points else r.challenger_points end,
          'loserPoints',case when r.winner_id = r.opponent_id then r.challenger_points else r.opponent_points end,
          'tie',r.winner_id is null,'forfeitedBy',r.forfeited_by,
          'participants', (select jsonb_agg(jsonb_build_object('id',q.id,'username',q.username,
            'avatarTone',q.avatar_tone,'title',private.title_name(q.title_badge_id),
            'totalPoints',q.total_points,'streakDays',q.streak_days) ||
            case when private.can_see(me,q.id) then jsonb_build_object('firstName',q.first_name) else '{}'::jsonb end)
            from public.profiles q where q.id in (r.challenger_id,r.opponent_id)))
      end as post
    from public.feed_posts f join public.profiles p on p.id=f.user_id
    left join public.visits v on v.id=f.visit_id
    left join lateral private.chain_identity(v.chain) ci on f.kind='logged'
    left join public.badges b on b.id=f.badge_id
    left join public.rivalries r on r.id=f.rivalry_id
    where f.user_id=any(authors) and f.created_at > now()-interval '7 days' and f.created_at <= now()
      and private.can_see(me,f.user_id) and not private.is_blocked(me,f.user_id)
      and (f.kind <> 'logged' or (v.status='counted' and v.user_id=f.user_id))
      and (f.kind <> 'rivalry_result' or (r.status='done'
        and not private.is_blocked(me,r.challenger_id) and not private.is_blocked(me,r.opponent_id)))
  ) x;
  -- Serialize first discoveries to keep lot order stable across simultaneous refreshes/devices.
  perform pg_advisory_xact_lock(hashtext('block_discovery'),hashtext(me::text));
  -- Oldest visible visit wins, including the original tie order. Never allocate
  -- a new identity value for a chain already discovered on a previous refresh.
  insert into public.discovered_shops(user_id,chain_key,chain)
  select me,first_seen.key,first_seen.display from (
    select distinct on (ci.key) ci.key,ci.display,j.ord
    from jsonb_array_elements(result) with ordinality as j(post,ord)
    cross join lateral private.chain_identity(j.post->>'chain') ci
    where j.post->>'kind'='logged' and ci.key <> ''
    order by ci.key,j.ord desc
  ) first_seen
  where not exists (select 1 from public.discovered_shops d
    where d.user_id=me and d.chain_key=first_seen.key)
  order by first_seen.ord desc
  on conflict do nothing;
  return result;
end;
$$;

create or replace function public.board_view(board text, period public.board_period) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  rows jsonb;
  mine jsonb;
  above bigint;
  players uuid[];
begin
  if auth.uid() is null then raise exception 'authentication_required' using errcode='42501'; end if;
  if board='friends' then
    select coalesce(jsonb_agg(to_jsonb(b) order by b.rank),'[]') into rows from public.friends_leaderboard(period) b;
    select value into mine from jsonb_array_elements(rows) where value->>'id'=auth.uid()::text;
  elsif board='everyone' then
    select coalesce(jsonb_agg(to_jsonb(b) order by b.rank),'[]') into rows from public.everyone_leaderboard(period) b;
    select value into mine from jsonb_array_elements(rows) where value->>'id'=auth.uid()::text;
  else raise exception 'invalid_board' using errcode='22023'; end if;

  -- Everyone already contains ranks 1..100 and our own row. Only a player
  -- below rank 101 needs another ranking pass to find their predecessor.
  if board='everyone' and (mine->>'rank')::bigint>101 then
    select array_agg(pp.id) into players from public.profile_private pp
    where pp.id=auth.uid() or (pp.show_on_everyone and pp.scoring_enabled and not private.is_blocked(auth.uid(),pp.id));
    select b.points into above from private.rank_players(players,private.period_start(period,now()),'infinity') b
      where b.rank=(mine->>'rank')::bigint-1;
  else
    select (value->>'points')::bigint into above from jsonb_array_elements(rows)
      where (value->>'rank')::bigint=(mine->>'rank')::bigint-1;
  end if;
  return jsonb_build_object('rows',rows,'me',mine,'toPass',above-(mine->>'points')::bigint+1);
end;
$$;

create or replace function public.app_snapshot() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  result jsonb;
  posts jsonb;
  notices jsonb;
  people uuid[];
  candidates jsonb;
begin
  if me is null then raise exception 'authentication_required' using errcode='42501'; end if;
  posts := public.block_feed();
  notices := public.list_notifications();
  candidates := public.rival_candidates('');
  select array_agg(distinct id) into people from (
    select me as id
    union select case when f.requester_id=me then f.addressee_id else f.requester_id end
      from public.friendships f where me in (f.requester_id,f.addressee_id) and f.status<>'blocked'
    union select r.challenger_id from public.rivalries r where me in (r.challenger_id,r.opponent_id)
    union select r.opponent_id from public.rivalries r where me in (r.challenger_id,r.opponent_id)
    union select (j.value->>'userId')::uuid from jsonb_array_elements(notices) j
    union select (q.value->>'id')::uuid from jsonb_array_elements(posts) j,
      lateral jsonb_array_elements(coalesce(j.value->'participants','[]')) q
  ) u;
  select jsonb_build_object(
    'profiles',coalesce((select jsonb_agg(jsonb_build_object(
      'id',p.id,'username',p.username,'firstName',p.first_name,'avatarTone',p.avatar_tone,
      'title',private.title_name(p.title_badge_id),'totalPoints',p.total_points,'streakDays',p.streak_days,
      'reachedAt',p.created_at,'visitCount',s.visits,'totalSpentCents',s.total_spent_cents,'topChain',s.top_chain,
      'weekPoints',private.points_between(p.id,private.period_start('week',now()),'infinity'),
      'weekVisits',(select count(*) from public.visits v where v.user_id=p.id and v.status='counted'
        and v.created_at>=private.period_start('week',now()))))
      from public.profiles p cross join lateral public.profile_stats(p.id) s
      where p.id=any(people) and private.can_see(me,p.id) and not private.is_blocked(me,p.id)),'[]'),
    'cards',coalesce((select jsonb_agg(to_jsonb(c)) from public.public_cards(people) c),'[]'),
    'rivalries',coalesce((select jsonb_agg(to_jsonb(r) order by r.created_at desc) from public.rivalries r
      where me in (r.challenger_id,r.opponent_id)
        and not private.is_blocked(me,r.challenger_id) and not private.is_blocked(me,r.opponent_id)),'[]'),
    'badges',coalesce((select jsonb_agg(jsonb_build_object('id',b.id,'name',b.name,'description',b.description,
      'earnedAt',ub.earned_at,'progress',case b.id
        when 'big-spender' then jsonb_build_object('current',least(3000,coalesce((select max(d.total_cents)
          from public.visit_details d join public.visits v on v.id=d.visit_id where d.user_id=me and v.status='counted'),0))/100.0,'total',30,'unit','dollars')
        when 'baja-blast-addict' then jsonb_build_object('current',(select count(*) from public.visits v
          cross join lateral private.chain_identity(v.chain) ci where v.user_id=me and v.status='counted'
          and ci.display='Taco Bell' and v.created_at>now()-interval '7 days'),'total',5,'unit','runs')
        when 'loyal-soldier' then jsonb_build_object('current',coalesce((select max(n) from (select count(*) n
          from public.visits v cross join lateral private.chain_identity(v.chain) ci
          where v.user_id=me and v.status='counted' group by ci.key) x),0),'total',10,'unit','runs')
        when 'the-tourist' then jsonb_build_object('current',(select count(distinct ci.key) from public.visits v
          cross join lateral private.chain_identity(v.chain) ci where v.user_id=me and v.status='counted'),'total',10,'unit','chains')
        else null end) order by b.sort)
      from public.badges b left join public.user_badges ub on ub.badge_id=b.id and ub.user_id=me
        and (ub.expires_at is null or ub.expires_at>now())),'[]'),
    'stats',(select to_jsonb(s) from public.profile_stats(me) s),
    'requests',coalesce((select jsonb_agg(to_jsonb(r)) from public.friend_requests() r),'[]'),
    'blocked',coalesce((select jsonb_agg(to_jsonb(b)) from public.blocked_users() b),'[]'),
    'shops',coalesce((select jsonb_agg(d.chain order by d.discovery_order) from public.discovered_shops d where d.user_id=me),'[]'),
    'feed',posts,'notifications',notices,
    'lock',(select to_jsonb(l) || case when l.reason='cooldown' then
      (select jsonb_build_object('won',r.winner_id=me,'startsToday',
         ((r.ends_at at time zone 'America/Chicago')::date+1)::timestamp at time zone 'America/Chicago'>now())
       from public.rivalries r where r.status='done' and r.winner_id is not null
         and me in(r.challenger_id,r.opponent_id)
         and not exists(select 1 from private.rivalry_wait_skips s where s.user_id=me and s.rivalry_id=r.id)
       order by r.ends_at desc limit 1) else '{}'::jsonb end from public.my_rivalry_lock() l),
    'boards',jsonb_build_object('friends',jsonb_build_object('week',public.board_view('friends','week'),
      'all',public.board_view('friends','all')),'everyone',jsonb_build_object('week',public.board_view('everyone','week'),
      'all',public.board_view('everyone','all'))),
    -- Same visibility checks as the standalone RPCs. Never attach paths to public cards.
    'avatars',coalesce((select jsonb_agg(to_jsonb(a)) from public.friend_avatars() a),'[]'),
    'records',public.rivalry_records(people || array(select (c->>'id')::uuid from jsonb_array_elements(candidates) c)),
    'candidates',candidates
  ) into result;
  return result;
end;
$$;
