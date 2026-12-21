-- The loser's day after a rivalry drops from 0.9x to 0.75x. Keep in step with POWER_DAY in rules.ts.
create or replace function private.multiplier_at(who uuid, at timestamptz) returns numeric
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select case when r.winner_id = who then 1.5 else 0.75 end
    from public.rivalries r
    where r.status = 'done' and r.winner_id is not null and who in (r.challenger_id, r.opponent_id)
      and (at at time zone 'America/Chicago')::date = (r.ends_at at time zone 'America/Chicago')::date + 1
    order by r.ends_at desc
    limit 1
  ), 1.0);
$$;
