-- Earned badges of any player the caller can see: themselves, a friend, or someone on the
-- Everyone board (shown there and scoring). Blocked players in either direction see nothing.
create function public.player_badges(target uuid)
returns table (id text, name text, description text, earned_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select b.id, b.name, b.description, ub.earned_at
  from public.user_badges ub
  join public.badges b on b.id = ub.badge_id
  where ub.user_id = target
    and (ub.expires_at is null or ub.expires_at > now())
    and auth.uid() is not null
    and (private.can_see(auth.uid(), target)
         or (not private.is_blocked(auth.uid(), target)
             and exists (select 1 from public.profile_private pp
                         where pp.id = target and pp.show_on_everyone and pp.scoring_enabled)))
  order by b.sort;
$$;
revoke execute on function public.player_badges(uuid) from public, anon;
grant execute on function public.player_badges(uuid) to authenticated, service_role;
