-- Drive-Thru Demon goes weekly, and a new all-time badge for #1 in the whole app.
--   Drive-Thru Demon   #1 on your own friends board THIS WEEK (points since Monday 12:00 AM
--                      Central, the board's "This week" view). Everyone starts the week at 0, so
--                      an hourly job takes it back from holders once Monday arrives.
--   Heavyweight Champ  #1 on the Everyone board all time. One holder in the whole app. Players who
--                      hide from Everyone or have scoring off can't hold it. Moves when passed.
-- Losing either one expires it and clears it as a title; taking it back posts again.

insert into public.badges (id, name, description, sort) values
  ('heavyweight-champ', 'Heavyweight Champ', '#1 on the Everyone board, all time', 6);
update public.badges set description = 'Hold #1 on your friends'' board this week'
where id = 'drive-thru-demon';

-- Expire a held badge and clear it as a title.
create function private.revoke_badge(who uuid, badge text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.user_badges set expires_at = now()
  where user_id = who and badge_id = badge and (expires_at is null or expires_at > now());
  if found then
    update public.profiles set title_badge_id = null where id = who and title_badge_id = badge;
  end if;
end;
$$;

create or replace function private.refresh_demon(who uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  board uuid[] := private.friend_board(who);
  top boolean;
begin
  select cardinality(board) > 1 and r.rank = 1 and r.points > 0
    and coalesce((select pp.scoring_enabled from public.profile_private pp where pp.id = who), false)
  into top
  from private.rank_players(board, private.period_start('week', now()), 'infinity') r
  where r.user_id = who;

  if coalesce(top, false) then
    perform private.award_badge(who, 'drive-thru-demon');
  else
    perform private.revoke_badge(who, 'drive-thru-demon');
  end if;
end;
$$;

-- Give Heavyweight Champ to the all-time #1 of everyone shown on Everyone; take it from anyone else.
create function private.refresh_champ() returns void
language plpgsql security definer set search_path = '' as $$
declare
  champ uuid;
  holder uuid;
begin
  -- One refresh at a time, so two simultaneous visits can't crown two champs.
  perform pg_advisory_xact_lock(hashtext('ffl.heavyweight-champ'));
  select r.user_id into champ
  from private.rank_players(
    (select array_agg(pp.id) from public.profile_private pp where pp.show_on_everyone and pp.scoring_enabled),
    '-infinity', 'infinity') r
  where r.rank = 1 and r.points > 0;

  for holder in
    select ub.user_id from public.user_badges ub
    where ub.badge_id = 'heavyweight-champ' and (ub.expires_at is null or ub.expires_at > now())
      and ub.user_id is distinct from champ
  loop
    perform private.revoke_badge(holder, 'heavyweight-champ');
  end loop;
  if champ is not null then
    perform private.award_badge(champ, 'heavyweight-champ');
  end if;
end;
$$;

-- Hourly: the week rolls over with no visit to trigger anything, so recheck current demons.
create function private.refresh_weekly_badges() returns int
language plpgsql security definer set search_path = '' as $$
declare
  holder uuid;
  n int := 0;
begin
  for holder in
    select ub.user_id from public.user_badges ub
    where ub.badge_id = 'drive-thru-demon' and (ub.expires_at is null or ub.expires_at > now())
  loop
    perform private.refresh_demon(holder);
    n := n + 1;
  end loop;
  return n;
end;
$$;

create or replace function private.visit_badges() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  who uuid := coalesce(new.user_id, old.user_id);
begin
  if exists (select 1 from public.profiles where id = who) then
    perform private.check_visit_badges(who);
    perform private.refresh_demon_around(who);
    perform private.refresh_champ();
  end if;
  return null;
end;
$$;

-- Scoring off/on changes every board; hiding from Everyone only changes the champ.
create or replace function private.scoring_badges() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.scoring_enabled is distinct from new.scoring_enabled then
    perform private.refresh_demon_around(new.id);
  end if;
  perform private.refresh_champ();
  return null;
end;
$$;

drop trigger profile_private_badges on public.profile_private;
create trigger profile_private_badges
after update of scoring_enabled, show_on_everyone on public.profile_private
for each row when (old.scoring_enabled is distinct from new.scoring_enabled
                   or old.show_on_everyone is distinct from new.show_on_everyone)
execute function private.scoring_badges();

-- A deleted account may have held the champ: crown the next player.
create function private.profile_deleted_badges() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.refresh_champ();
  return null;
end;
$$;

create trigger profiles_deleted_badges
after delete on public.profiles
for each statement execute function private.profile_deleted_badges();

revoke execute on function private.revoke_badge(uuid, text), private.refresh_champ(),
  private.refresh_weekly_badges(), private.profile_deleted_badges()
  from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('refresh-weekly-badges', '7 * * * *', 'select private.refresh_weekly_badges()');
  end if;
end;
$$;

-- Re-judge current demons by this week's points and crown the champ.
select private.refresh_weekly_badges();
select private.refresh_champ();
