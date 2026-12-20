-- Profile photos. Users upload to a private drop folder; the set-avatar Edge Function checks
-- the photo with AWS Rekognition and only then copies it into the avatars bucket and sets
-- avatar_path. Photos are visible to the owner and their friends only: strangers on the
-- Everyone board, stranger rivals and search results keep the color-and-initial avatar.

-- Path inside the avatars bucket ({user_id}/{uuid}.jpg). Written only by the Edge Function
-- (users may update avatar_tone and nothing else on profiles).
alter table public.profiles add column avatar_path text;

-- Every check, kept for abuse review and the daily attempt limit. No policies: server only.
create table public.avatar_checks (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  approved boolean not null,
  -- Rekognition moderation labels that caused a rejection (empty when approved).
  labels text[] not null default '{}',
  created_at timestamptz not null default now()
);
create index avatar_checks_user_recent on public.avatar_checks (user_id, created_at desc);
alter table public.avatar_checks enable row level security;
revoke all on public.avatar_checks from anon, authenticated;
grant all on public.avatar_checks to service_role;

-- Photo paths for the caller and their friends (blocked pairs excluded). Strangers never
-- appear, so the app can't even ask for their photos.
create function public.friend_avatars()
returns table (id uuid, avatar_path text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.avatar_path
  from public.profiles p
  where p.avatar_path is not null
    and auth.uid() is not null
    and private.can_see(auth.uid(), p.id)
    and not private.is_blocked(auth.uid(), p.id);
$$;
revoke execute on function public.friend_avatars() from public, anon;
grant execute on function public.friend_avatars() to authenticated, service_role;

-- Storage lives only on the hosted project (and local Supabase); the plain-Postgres test
-- harness has no storage schema, so this part is skipped there.
do $storage$
begin
  if to_regclass('storage.buckets') is null then return; end if;

  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
    ('avatar-uploads', 'avatar-uploads', false, 2097152, array['image/jpeg']),
    ('avatars', 'avatars', false, 2097152, array['image/jpeg'])
  on conflict (id) do nothing;

  -- Drop folder: each user writes, reads and removes only inside their own folder.
  execute $p$
    create policy "avatar-uploads: own folder" on storage.objects
      for all to authenticated
      using (bucket_id = 'avatar-uploads' and (storage.foldername(name))[1] = (select auth.uid())::text)
      with check (bucket_id = 'avatar-uploads' and (storage.foldername(name))[1] = (select auth.uid())::text)
  $p$;

  -- Approved photos: read by the owner and friends. Only the Edge Function writes here.
  execute $p$
    create policy "avatars: self and friends read" on storage.objects
      for select to authenticated
      using (
        bucket_id = 'avatars'
        and (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$'
        and private.can_see((select auth.uid()), ((storage.foldername(name))[1])::uuid)
        and not private.is_blocked((select auth.uid()), ((storage.foldername(name))[1])::uuid)
      )
  $p$;
end;
$storage$;
