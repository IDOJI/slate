-- Optional calendar-settings sharing. Run once in the existing Slate project.
-- This does not change task schema v3, existing rows or mutation receipts.
-- The app uploads only AES-GCM encrypted settings, never Google OAuth tokens,
-- the encryption key, calendar event bodies or downloaded iCal caches.
begin;
create table if not exists public.slate_calendar_devices (
 owner_id uuid not null references auth.users(id),
 share_id text not null check (share_id ~ '^[a-f0-9]{32}$'),
 device_id text not null check (device_id ~ '^[a-f0-9]{32}$'),
 encrypted jsonb not null check (
  jsonb_typeof(encrypted) = 'object' and encrypted ?& array['version','iv','data']
  and encrypted - 'version' - 'iv' - 'data' = '{}'::jsonb
  and jsonb_typeof(encrypted->'version') = 'number' and encrypted->>'version' = '1'
  and jsonb_typeof(encrypted->'iv') = 'string' and length(encrypted->>'iv') = 16
  and jsonb_typeof(encrypted->'data') = 'string' and length(encrypted->>'data') between 22 and 700000
  and octet_length(encrypted::text) <= 710000
 ),
 primary key (owner_id, share_id, device_id)
);
alter table public.slate_calendar_devices enable row level security;
do $$ begin
 if not exists(select 1 from pg_policies where schemaname='public' and tablename='slate_calendar_devices' and policyname='slate_calendar_owner_select') then
  create policy slate_calendar_owner_select on public.slate_calendar_devices for select to authenticated using ((select auth.uid()) = owner_id);
 end if;
 if not exists(select 1 from pg_policies where schemaname='public' and tablename='slate_calendar_devices' and policyname='slate_calendar_owner_insert') then
  create policy slate_calendar_owner_insert on public.slate_calendar_devices for insert to authenticated with check ((select auth.uid()) = owner_id);
 end if;
 if not exists(select 1 from pg_policies where schemaname='public' and tablename='slate_calendar_devices' and policyname='slate_calendar_owner_update') then
  create policy slate_calendar_owner_update on public.slate_calendar_devices for update to authenticated using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);
 end if;
end $$;
revoke all on public.slate_calendar_devices from anon;
revoke delete,truncate,references,trigger on public.slate_calendar_devices from authenticated;
grant select,insert,update on public.slate_calendar_devices to authenticated;
notify pgrst, 'reload schema';
commit;
