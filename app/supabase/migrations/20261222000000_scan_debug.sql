-- TESTING ONLY: what the phone read on each scan, so a misread receipt can be replayed against
-- parse.ts. Local test builds (EXPO_PUBLIC_DEV_SKIP=1) send it; store builds never do. Rows
-- are write-only for the app and deleted after 7 days. Drop this table before launch.
create table public.scan_debug (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  lines jsonb not null,   -- ML Kit lines with frames, as parse.ts receives them
  parsed jsonb not null,  -- parseReceipt's result
  created_at timestamptz not null default now()
);
alter table public.scan_debug enable row level security;
revoke all on public.scan_debug from public, anon, authenticated;
grant insert (lines, parsed) on public.scan_debug to authenticated;
create policy scan_debug_insert on public.scan_debug for insert to authenticated
  with check (user_id = auth.uid() and pg_column_size(lines) < 200000);

create function private.trim_scan_debug() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.scan_debug where created_at < now() - interval '7 days';
  return null;
end;
$$;
create trigger scan_debug_trim after insert on public.scan_debug
  for each statement execute function private.trim_scan_debug();
