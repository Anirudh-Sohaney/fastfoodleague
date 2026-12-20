-- Sign-up checks this before emailing a code, so an existing account is told to sign in
-- instead of getting a fresh code. Only finished accounts (with a profile) count: someone who
-- verified an email but never picked a username can still resume sign-up.
-- The sign-in tab already says when an email has no account, so this reveals nothing new.
create or replace function public.account_exists(email text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from auth.users u
    join public.profiles p on p.id = u.id
    where lower(u.email) = lower(trim(account_exists.email))
  );
$$;

revoke all on function public.account_exists(text) from public;
grant execute on function public.account_exists(text) to anon, authenticated;
