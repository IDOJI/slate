-- Slate 0.4: run this file in a new OR existing Slate Supabase project's SQL Editor.
-- Reapplying upgrades prior schemas without removing rows or mutation receipts.
-- This file is delivered for manual deployment; the desktop app never runs DDL.
-- No hard delete is exposed. Tombstones and mutation receipts are retained.
-- Auth: email/password. Application key: sb_publishable_* (or legacy anon).
-- References:
-- https://supabase.com/docs/guides/database/functions
-- https://supabase.com/docs/guides/database/postgres/row-level-security
-- https://supabase.com/docs/guides/getting-started/api-keys

begin;

create table if not exists public.categories (
  owner_id uuid not null references auth.users(id),
  id text not null check (id ~ '^[A-Za-z0-9_-]{1,128}$'),
  name text not null check (char_length(name) between 1 and 500),
  sort_key text not null,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  deleted_at timestamptz,
  primary key (owner_id, id)
);

create table if not exists public.sections (
  owner_id uuid not null references auth.users(id),
  id text not null check (id ~ '^[A-Za-z0-9_-]{1,128}$'),
  category_id text not null,
  name text not null check (char_length(name) between 1 and 500),
  sort_key text not null,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  deleted_at timestamptz,
  primary key (owner_id, id),
  foreign key (owner_id, category_id) references public.categories(owner_id, id)
);

create table if not exists public.tasks (
  owner_id uuid not null references auth.users(id),
  id text not null check (id ~ '^[A-Za-z0-9_-]{1,128}$'),
  category_id text not null,
  section_id text,
  title text not null check (char_length(title) between 1 and 2000),
  notes text not null default '' check (char_length(notes) <= 1000000),
  sort_key text not null,
  scheduled_date date,
  scheduled_start_minute integer,
  scheduled_end_minute integer,
  deadline_date date,
  dday_enabled boolean not null default false,
  completed_at timestamptz,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  deleted_at timestamptz,
  primary key (owner_id, id),
  foreign key (owner_id, category_id) references public.categories(owner_id, id),
  foreign key (owner_id, section_id) references public.sections(owner_id, id)
);

-- The full file doubles as the idempotent v0.1 -> v0.2 migration.
alter table public.tasks add column if not exists dday_enabled boolean not null default false;
do $$
begin
  if not exists (select 1 from pg_constraint where conrelid='public.tasks'::regclass and conname='slate_dday_requires_deadline') then
    alter table public.tasks add constraint slate_dday_requires_deadline check (not dday_enabled or deadline_date is not null);
  end if;
end $$;

-- Schema 3 adds date-local minute ranges. End=1440 means midnight after that date.
alter table public.tasks add column if not exists scheduled_start_minute integer;
alter table public.tasks add column if not exists scheduled_end_minute integer;
do $$
begin
  if not exists (select 1 from pg_constraint where conrelid='public.tasks'::regclass and conname='slate_schedule_time_range') then
    alter table public.tasks add constraint slate_schedule_time_range check (
      (scheduled_start_minute is null and scheduled_end_minute is null) or
      (scheduled_start_minute is not null and scheduled_end_minute is not null and scheduled_date is not null
        and scheduled_start_minute >= 0 and scheduled_start_minute < scheduled_end_minute and scheduled_end_minute <= 1440)
    );
  end if;
end $$;

-- A permanent receipt makes a retry after a lost HTTP response a no-op, even if
-- another device has edited the same task in the meantime. Never purge receipts
-- while an old device/backup may still retry its outbox.
create table if not exists public.slate_mutation_receipts (
  owner_id uuid not null references auth.users(id),
  mutation_id text not null check (char_length(mutation_id) between 1 and 200),
  entity text not null,
  entity_id text not null,
  payload_hash text not null,
  applied_at timestamptz not null default clock_timestamp(),
  primary key (owner_id, mutation_id)
);

alter table public.categories enable row level security;
alter table public.sections enable row level security;
alter table public.tasks enable row level security;
alter table public.slate_mutation_receipts enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='categories' and policyname='slate_select_owner') then
    create policy slate_select_owner on public.categories for select to authenticated using ((select auth.uid()) = owner_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='sections' and policyname='slate_select_owner') then
    create policy slate_select_owner on public.sections for select to authenticated using ((select auth.uid()) = owner_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='tasks' and policyname='slate_select_owner') then
    create policy slate_select_owner on public.tasks for select to authenticated using ((select auth.uid()) = owner_id);
  end if;
end $$;

-- Client writes go through the constrained RPC below. No direct insert/update,
-- hard delete or receipt access is granted to anonymous/authenticated clients.
revoke all on public.categories, public.sections, public.tasks, public.slate_mutation_receipts from anon, authenticated;
grant select on public.categories, public.sections, public.tasks to authenticated;

create or replace function public.slate_stamp_server_time()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    new.created_at := old.created_at;
    new.updated_at := greatest(clock_timestamp(), old.updated_at + interval '1 microsecond');
  else
    new.updated_at := clock_timestamp();
  end if;
  return new;
end $$;

create or replace trigger slate_server_time before insert or update on public.categories
for each row execute function public.slate_stamp_server_time();
create or replace trigger slate_server_time before insert or update on public.sections
for each row execute function public.slate_stamp_server_time();
create or replace trigger slate_server_time before insert or update on public.tasks
for each row execute function public.slate_stamp_server_time();
revoke execute on function public.slate_stamp_server_time() from public, anon, authenticated;

create or replace function public.slate_apply_change(p_entity text, p_mutation_id text, p_value jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner uuid := auth.uid();
  v_id text := p_value->>'id';
  v_receipt public.slate_mutation_receipts%rowtype;
  v_hash text := md5(p_value::text);
  v_result jsonb;
begin
  if v_owner is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  if p_entity is null or p_entity not in ('categories','sections','tasks') then raise exception 'Invalid entity'; end if;
  if p_mutation_id is null or char_length(p_mutation_id) not between 1 and 200 then raise exception 'Invalid mutation ID'; end if;
  if jsonb_typeof(p_value) is distinct from 'object' or v_id is null or v_id !~ '^[A-Za-z0-9_-]{1,128}$' then raise exception 'Invalid row ID'; end if;

  -- Same account mutations are serialized for a single, deterministic commit
  -- order. Hash collisions only serialize unrelated accounts; ownership is still
  -- taken exclusively from auth.uid(), never from JSON or a parameter.
  perform pg_advisory_xact_lock(hashtextextended(v_owner::text, 0));
  select * into v_receipt from public.slate_mutation_receipts
    where owner_id = v_owner and mutation_id = p_mutation_id;
  if found then
    if v_receipt.entity <> p_entity or v_receipt.entity_id <> v_id or v_receipt.payload_hash <> v_hash then
      raise exception 'Mutation ID reused with different content; use an independent database per device';
    end if;
    return jsonb_build_object('applied', false, 'duplicate', true);
  end if;

  -- Each account has its own literal 'inbox'; composite owner/id keys avoid
  -- leaking or sharing the built-in category between accounts.
  insert into public.categories(owner_id,id,name,sort_key)
  values(v_owner,'inbox','Inbox','a0') on conflict(owner_id,id) do nothing;

  if p_entity = 'categories' then
    if v_id = 'inbox' and p_value->>'deleted_at' is not null then raise exception 'Inbox cannot be trashed'; end if;
    insert into public.categories(owner_id,id,name,sort_key,created_at,deleted_at)
    values(v_owner,v_id,p_value->>'name',p_value->>'sort_key',coalesce((p_value->>'created_at')::timestamptz,clock_timestamp()),(p_value->>'deleted_at')::timestamptz)
    on conflict(owner_id,id) do update set
      name=excluded.name,sort_key=excluded.sort_key,deleted_at=excluded.deleted_at
    returning to_jsonb(categories.*) into v_result;
  elsif p_entity = 'sections' then
    insert into public.sections(owner_id,id,category_id,name,sort_key,created_at,deleted_at)
    values(v_owner,v_id,p_value->>'category_id',p_value->>'name',p_value->>'sort_key',coalesce((p_value->>'created_at')::timestamptz,clock_timestamp()),(p_value->>'deleted_at')::timestamptz)
    on conflict(owner_id,id) do update set
      category_id=excluded.category_id,name=excluded.name,sort_key=excluded.sort_key,deleted_at=excluded.deleted_at
    returning to_jsonb(sections.*) into v_result;
  else
    if p_value ? 'dday_enabled' and jsonb_typeof(p_value->'dday_enabled') is distinct from 'boolean' then raise exception 'D-Day enabled must be a JSON boolean'; end if;
    if (p_value ? 'scheduled_start_minute') <> (p_value ? 'scheduled_end_minute') then raise exception 'Both schedule time fields are required together'; end if;
    if p_value ? 'scheduled_start_minute' and
      (jsonb_typeof(p_value->'scheduled_start_minute') not in ('number','null') or jsonb_typeof(p_value->'scheduled_end_minute') not in ('number','null')) then
      raise exception 'Schedule times must be JSON integer minutes or null';
    end if;
    insert into public.tasks(owner_id,id,category_id,section_id,title,notes,sort_key,scheduled_date,scheduled_start_minute,scheduled_end_minute,deadline_date,dday_enabled,completed_at,created_at,deleted_at)
    values(v_owner,v_id,p_value->>'category_id',p_value->>'section_id',p_value->>'title',coalesce(p_value->>'notes',''),p_value->>'sort_key',
      (p_value->>'scheduled_date')::date,(p_value->>'scheduled_start_minute')::integer,(p_value->>'scheduled_end_minute')::integer,
      (p_value->>'deadline_date')::date,coalesce((p_value->>'dday_enabled')::boolean,false),(p_value->>'completed_at')::timestamptz,
      coalesce((p_value->>'created_at')::timestamptz,clock_timestamp()),(p_value->>'deleted_at')::timestamptz)
    on conflict(owner_id,id) do update set
      category_id=excluded.category_id,section_id=excluded.section_id,title=excluded.title,notes=excluded.notes,sort_key=excluded.sort_key,
      scheduled_date=excluded.scheduled_date,deadline_date=excluded.deadline_date,
      scheduled_start_minute=case when p_value ? 'scheduled_start_minute' then excluded.scheduled_start_minute else tasks.scheduled_start_minute end,
      scheduled_end_minute=case when p_value ? 'scheduled_end_minute' then excluded.scheduled_end_minute else tasks.scheduled_end_minute end,
      dday_enabled=case when p_value ? 'dday_enabled' then excluded.dday_enabled else tasks.dday_enabled end,
      completed_at=excluded.completed_at,deleted_at=excluded.deleted_at
    returning to_jsonb(tasks.*) into v_result;
  end if;

  insert into public.slate_mutation_receipts(owner_id,mutation_id,entity,entity_id,payload_hash)
  values(v_owner,p_mutation_id,p_entity,v_id,v_hash);
  return jsonb_build_object('applied', true, 'row', v_result);
end $$;

revoke execute on function public.slate_apply_change(text,text,jsonb) from public, anon;
grant execute on function public.slate_apply_change(text,text,jsonb) to authenticated;

-- A v0.4 client checks this before pushing edits, since older RPCs would ignore
-- the new JSON fields. This is installed atomically with the columns and RPC above.
create or replace function public.slate_schema_version()
returns integer language sql stable set search_path = '' as $$ select 3 $$;
revoke execute on function public.slate_schema_version() from public, anon;
grant execute on function public.slate_schema_version() to authenticated;

commit;

-- Verification before production: create two disposable Auth accounts and test
-- that account A cannot SELECT B's rows; anon cannot read/write; p_value.owner_id
-- cannot impersonate B; duplicate mutation returns duplicate=true; a modified
-- payload with a reused mutation ID fails; DELETE through REST is forbidden.
-- Client v0.4 polls every 30s and on reconnect. Realtime publication is optional
-- future work and is not needed for correctness of the current pull algorithm.
