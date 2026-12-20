-- Display-only app adapters. All totals, ranks, badge progress and eligibility stay on the server.
create function public.board_view(board text, period public.board_period) returns jsonb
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
    select (value->>'points')::bigint into above from jsonb_array_elements(rows)
      where (value->>'rank')::bigint=(mine->>'rank')::bigint-1;
  elsif board='everyone' then
    select coalesce(jsonb_agg(to_jsonb(b) order by b.rank),'[]') into rows from public.everyone_leaderboard(period) b;
    select value into mine from jsonb_array_elements(rows) where value->>'id'=auth.uid()::text;
    -- The player immediately above may be outside the top 100. Never derive the gap from a partial list.
    select array_agg(pp.id) into players from public.profile_private pp
    where pp.id=auth.uid() or (pp.show_on_everyone and pp.scoring_enabled and not private.is_blocked(auth.uid(),pp.id));
    select b.points into above from private.rank_players(players,private.period_start(period,now()),'infinity') b
      where b.rank=(mine->>'rank')::bigint-1;
  else raise exception 'invalid_board' using errcode='22023'; end if;
  return jsonb_build_object('rows',rows,'me',mine,'toPass',above-(mine->>'points')::bigint+1);
end;
$$;

-- Eligible strangers, from the entire population, not just the leaderboard's first 100.
create function public.rival_candidates(query text default '') returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(x) order by x.distance,x.username),'[]') from (
    select p.id,p.username,p.avatar_tone,private.title_name(p.title_badge_id) as title,
      p.total_points as points,p.streak_days,
      abs(p.total_points::bigint-(select total_points from public.profiles where id=auth.uid())) as distance
    from public.profiles p join public.profile_private pp on pp.id=p.id
    where auth.uid() is not null and p.id<>auth.uid() and pp.show_on_everyone and pp.scoring_enabled
      and exists(select 1 from public.profile_private where id=auth.uid() and show_on_everyone)
      and not private.are_friends(auth.uid(),p.id) and not private.is_blocked(auth.uid(),p.id)
      and private.rivalry_locked_until(p.id) is null
      and (query='' or p.username like replace(replace(replace(lower(query),'\','\\'),'_','\_'),'%','\%') || '%')
    order by distance,p.username limit 20
  ) x;
$$;

create function public.rivalry_records(ids uuid[]) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(c.id,jsonb_build_object(
    'wins',(select count(*) from public.rivalries r where r.status='done' and r.winner_id=c.id),
    'losses',(select count(*) from public.rivalries r where r.status='done' and r.winner_id is not null
      and r.winner_id<>c.id and c.id in (r.challenger_id,r.opponent_id)))),'{}')
  from public.public_cards(ids) c;
$$;

create function public.app_snapshot() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  result jsonb;
  posts jsonb;
  notices jsonb;
  people uuid[];
begin
  if me is null then raise exception 'authentication_required' using errcode='42501'; end if;
  posts := public.block_feed();
  notices := public.list_notifications();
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
      where private.can_see(me,p.id) and not private.is_blocked(me,p.id)),'[]'),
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
    'records',public.rivalry_records(people),
    'candidates',public.rival_candidates('')
  ) into result;
  return result;
end;
$$;

-- The sole existing real user was verified in auth.users before this migration was authored.
-- Do not create auth users here. Only register the verified account if its profile still exists.
insert into private.test_accounts(user_id,note)
select id,'Existing development account; authorized for rivalry wait skip'
from public.profiles where id='afa22588-1e48-4767-bf97-f3fed3c69e50'
on conflict do nothing;

revoke execute on function public.board_view(text,public.board_period),public.rival_candidates(text),
  public.rivalry_records(uuid[]),public.app_snapshot() from public,anon;
grant execute on function public.board_view(text,public.board_period),public.rival_candidates(text),
  public.rivalry_records(uuid[]),public.app_snapshot() to authenticated,service_role;
