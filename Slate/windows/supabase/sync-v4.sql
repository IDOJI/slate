-- Additive upgrade after schema.sql. Keeps v3 clients and all existing rows.
-- Apply the entire file as one transaction. No client secret is needed.
begin;

-- Refuse an unexpected deployment before installing the change feed.
do $$
begin
  if public.slate_schema_version() is null or public.slate_schema_version() not in (3, 4) then
    raise exception 'Expected Slate schema 3 or 4';
  end if;
end $$;

create table if not exists public.slate_sync_heads (
  owner_id uuid primary key references auth.users(id), revision bigint not null default 0
);
create table if not exists public.slate_sync_changes (
  owner_id uuid not null references auth.users(id), revision bigint not null,
  entity text not null, entity_id text not null, previous_value jsonb,
  primary key(owner_id,revision)
);
create table if not exists public.slate_v4_receipts (
  owner_id uuid not null references auth.users(id), mutation_id text not null,
  entity text not null, entity_id text not null, payload_hash text not null,
  primary key(owner_id,mutation_id)
);
create index if not exists slate_sync_entity_history on public.slate_sync_changes(owner_id,entity,entity_id,revision desc);
alter table public.slate_sync_heads enable row level security;
alter table public.slate_sync_changes enable row level security;
alter table public.slate_v4_receipts enable row level security;
revoke all on public.slate_sync_heads,public.slate_sync_changes,public.slate_v4_receipts from anon,authenticated;

create or replace function public.slate_record_change() returns trigger
language plpgsql security definer set search_path='' as $$
declare v_revision bigint;
begin
  -- Updating one owner row serializes revision allocation until COMMIT. A
  -- sequence alone would allow a late transaction to fall behind a cursor.
  insert into public.slate_sync_heads(owner_id,revision) values(new.owner_id,1)
  on conflict(owner_id) do update set revision=slate_sync_heads.revision+1
  returning revision into v_revision;
  insert into public.slate_sync_changes(owner_id,revision,entity,entity_id,previous_value)
  values(new.owner_id,v_revision,tg_table_name,new.id,case when tg_op='UPDATE' then to_jsonb(old) else null end);
  return new;
end $$;
revoke execute on function public.slate_record_change() from public,anon,authenticated;
create or replace trigger slate_change_feed after insert or update on public.categories for each row execute function public.slate_record_change();
create or replace trigger slate_change_feed after insert or update on public.sections for each row execute function public.slate_record_change();
create or replace trigger slate_change_feed after insert or update on public.tasks for each row execute function public.slate_record_change();

-- Bootstrap the cursor feed without changing existing rows or timestamps.
do $$
declare r record; n bigint;
begin
  for r in select owner_id,'categories'::text as entity,id from public.categories
    union all select owner_id,'sections',id from public.sections
    union all select owner_id,'tasks',id from public.tasks
  loop
    if not exists(select 1 from public.slate_sync_changes where owner_id=r.owner_id and entity=r.entity and entity_id=r.id) then
      insert into public.slate_sync_heads(owner_id,revision) values(r.owner_id,1)
      on conflict(owner_id) do update set revision=slate_sync_heads.revision+1 returning revision into n;
      insert into public.slate_sync_changes(owner_id,revision,entity,entity_id) values(r.owner_id,n,r.entity,r.id);
    end if;
  end loop;
end $$;

-- Canonicalize timestamp spelling before comparing local ISO strings to JSON
-- emitted by PostgreSQL. Ignore server-managed identity/timestamps.
create or replace function public.slate_sync_content(v jsonb) returns jsonb
language plpgsql stable set search_path='' as $$
declare k text; result jsonb:=v-'owner_id'-'id'-'created_at'-'updated_at';
begin
  if v is null or v='null'::jsonb then return null; end if;
  foreach k in array array['completed_at','deleted_at'] loop
    if result->>k is not null then result:=jsonb_set(result,array[k],to_jsonb((result->>k)::timestamptz)); end if;
  end loop;
  return result;
end $$;
revoke execute on function public.slate_sync_content(jsonb) from public,anon,authenticated;

create or replace function public.slate_apply_change_v4(p_entity text,p_mutation_id text,p_value jsonb,p_base jsonb,p_base_known boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  u uuid:=auth.uid(); current_row jsonb; old jsonb; desired jsonb; remote jsonb;
  merged jsonb; fields text[]; k text; group_keys text[]; groups jsonb; g jsonb;
  changed boolean; remote_changed boolean; collision boolean:=false;
  conflicts text[]:=array[]::text[]; result jsonb; receipt public.slate_v4_receipts%rowtype;
  legacy public.slate_mutation_receipts%rowtype;
begin
  if u is null then raise exception 'Authentication required' using errcode='42501'; end if;
  if p_entity is null or p_entity not in ('categories','sections','tasks') then raise exception 'Invalid entity'; end if;
  if p_mutation_id is null or length(p_mutation_id) not between 1 and 180 or jsonb_typeof(p_value) is distinct from 'object'
    or p_value->>'id' is null or p_value->>'id' !~ '^[A-Za-z0-9_-]{1,128}$' then raise exception 'Invalid mutation'; end if;
  if p_base_known is null or (p_base is not null and p_base<>'null'::jsonb and jsonb_typeof(p_base)<>'object') then raise exception 'Invalid base'; end if;
  perform pg_advisory_xact_lock(hashtextextended(u::text,0));
  execute format('select to_jsonb(t) from public.%I t where owner_id=$1 and id=$2',p_entity) into current_row using u,p_value->>'id';
  select * into receipt from public.slate_v4_receipts where owner_id=u and mutation_id=p_mutation_id;
  if found then
    if receipt.entity<>p_entity or receipt.entity_id<>p_value->>'id' or receipt.payload_hash<>md5(p_value::text) then raise exception 'Mutation ID reused'; end if;
    return jsonb_build_object('duplicate',true,'row',current_row);
  end if;
  -- A pre-upgrade outbox may be retrying a v3 request whose response was lost.
  select * into legacy from public.slate_mutation_receipts where owner_id=u and mutation_id=p_mutation_id;
  if found then
    if legacy.entity<>p_entity or legacy.entity_id<>p_value->>'id' or legacy.payload_hash<>md5(p_value::text) then raise exception 'Mutation ID reused'; end if;
    return jsonb_build_object('duplicate',true,'row',current_row);
  end if;
  desired:=public.slate_sync_content(p_value); remote:=public.slate_sync_content(current_row); old:=public.slate_sync_content(p_base);
  if p_entity='tasks' then
    fields:=array['title','notes','sort_key','category_id','section_id','scheduled_date','scheduled_start_minute','scheduled_end_minute','deadline_date','dday_enabled','completed_at','deleted_at'];
    groups:='[["title"],["notes"],["sort_key"],["category_id","section_id"],["scheduled_date","scheduled_start_minute","scheduled_end_minute"],["deadline_date","dday_enabled"],["completed_at"],["deleted_at"]]'::jsonb;
  elsif p_entity='sections' then fields:=array['name','category_id','sort_key','deleted_at']; groups:='[["name"],["category_id"],["sort_key"],["deleted_at"]]'::jsonb;
  else fields:=array['name','sort_key','deleted_at']; groups:='[["name"],["sort_key"],["deleted_at"]]'::jsonb;
  end if;
  -- Whitelist fields; absent legacy fields never clear newer values.
  desired:=(select coalesce(jsonb_object_agg(key,value),'{}') from jsonb_each(desired) where key=any(fields));
  old:=(select jsonb_object_agg(key,value) from jsonb_each(old) where key=any(fields));
  merged:=coalesce(remote,'{}');
  if current_row is null then
    if p_base_known and old is not null then conflicts:=array['missing']; end if;
    merged:=desired;
  elsif not p_base_known or old is null then
    if exists(select 1 from jsonb_each(desired) where value is distinct from remote->key) then conflicts:=array['baseline']; end if;
    merged:=remote||desired;
  else
    -- Deletion versus any other edit requires an explicit choice. A stale
    -- offline edit must not silently resurrect or erase a changed item.
    if ((desired->'deleted_at' is distinct from old->'deleted_at') and remote is distinct from old and remote is distinct from desired)
      or ((remote->'deleted_at' is distinct from old->'deleted_at') and desired is distinct from old and remote is distinct from desired) then
      conflicts:=array['deleted_at'];
    end if;
    for g in select value from jsonb_array_elements(groups) loop
      group_keys:=array(select jsonb_array_elements_text(g)); changed:=false; remote_changed:=false; collision:=false;
      foreach k in array group_keys loop
        if desired ? k and desired->k is distinct from old->k then changed:=true; end if;
        if remote->k is distinct from old->k then remote_changed:=true; end if;
        if desired ? k and desired->k is distinct from remote->k then collision:=true; end if;
      end loop;
      if changed then
        if remote_changed and collision then conflicts:=conflicts||group_keys; end if;
        foreach k in array group_keys loop if desired ? k then merged:=jsonb_set(merged,array[k],desired->k); end if; end loop;
      end if;
    end loop;
  end if;
  if 'deleted_at'=any(conflicts) and desired ? 'deleted_at' then merged:=jsonb_set(merged,array['deleted_at'],desired->'deleted_at'); end if;
  merged:=coalesce(current_row,p_value)||merged;
  if cardinality(conflicts)>0 then return jsonb_build_object('conflict',true,'fields',conflicts,'row',current_row,'candidate',merged); end if;
  result:=public.slate_apply_change(p_entity,'v4:'||p_mutation_id,merged);
  insert into public.slate_v4_receipts(owner_id,mutation_id,entity,entity_id,payload_hash)
  values(u,p_mutation_id,p_entity,p_value->>'id',md5(p_value::text));
  return result;
end $$;
revoke execute on function public.slate_apply_change_v4(text,text,jsonb,jsonb,boolean) from public,anon;
grant execute on function public.slate_apply_change_v4(text,text,jsonb,jsonb,boolean) to authenticated;

-- Keep-both clients must never enter the older field-merge path for divergent
-- concurrent content. The owner lock is the same lock used by both write RPCs.
create or replace function public.slate_apply_change_keep_both(p_entity text,p_mutation_id text,p_value jsonb,p_base jsonb,p_base_known boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  u uuid:=auth.uid(); current_row jsonb; desired jsonb; remote jsonb; old jsonb; differences text[];
begin
  if u is null then raise exception 'Authentication required' using errcode='42501'; end if;
  if p_entity is null or p_entity not in ('categories','sections','tasks') then raise exception 'Invalid entity'; end if;
  if p_mutation_id is null or length(p_mutation_id) not between 1 and 180 or jsonb_typeof(p_value) is distinct from 'object'
    or p_value->>'id' is null or p_value->>'id' !~ '^[A-Za-z0-9_-]{1,128}$' then raise exception 'Invalid mutation'; end if;
  if p_base_known is null or (p_base is not null and p_base<>'null'::jsonb and jsonb_typeof(p_base)<>'object') then raise exception 'Invalid base'; end if;
  perform pg_advisory_xact_lock(hashtextextended(u::text,0));
  -- Retries use the original receipt, including pre-upgrade v3 receipts.
  if exists(select 1 from public.slate_v4_receipts where owner_id=u and mutation_id=p_mutation_id)
    or exists(select 1 from public.slate_mutation_receipts where owner_id=u and mutation_id=p_mutation_id) then
    return public.slate_apply_change_v4(p_entity,p_mutation_id,p_value,p_base,p_base_known);
  end if;
  execute format('select to_jsonb(t) from public.%I t where owner_id=$1 and id=$2',p_entity) into current_row using u,p_value->>'id';
  desired:=public.slate_sync_content(p_value);remote:=public.slate_sync_content(current_row);old:=public.slate_sync_content(p_base);
  differences:=array(select key from jsonb_each(desired) where value is distinct from remote->key);
  if current_row is not null and cardinality(differences)>0 and (not p_base_known or old is null or remote is distinct from old) then
    return jsonb_build_object('conflict',true,'fields',differences,'row',current_row,'candidate',p_value||jsonb_build_object('owner_id',u));
  end if;
  return public.slate_apply_change_v4(p_entity,p_mutation_id,p_value,p_base,p_base_known);
end $$;
revoke execute on function public.slate_apply_change_keep_both(text,text,jsonb,jsonb,boolean) from public,anon;
grant execute on function public.slate_apply_change_keep_both(text,text,jsonb,jsonb,boolean) to authenticated;

create or replace function public.slate_pull_changes(p_cursor bigint default 0,p_limit integer default 300)
returns jsonb language sql stable security definer set search_path='' as $$
  with page as (
    select revision,entity,entity_id from public.slate_sync_changes
    where owner_id=auth.uid() and revision>greatest(p_cursor,0)
    order by revision limit least(greatest(p_limit,1),500)
  ), tasks as (
    select t.* from public.tasks t where t.owner_id=auth.uid() and exists(select 1 from page where entity='tasks' and entity_id=t.id)
  ), sections as (
    select s.* from public.sections s where s.owner_id=auth.uid() and
      (exists(select 1 from page where entity='sections' and entity_id=s.id) or exists(select 1 from tasks t where t.section_id=s.id))
  ), categories as (
    select c.* from public.categories c where c.owner_id=auth.uid() and
      (exists(select 1 from page where entity='categories' and entity_id=c.id) or exists(select 1 from tasks t where t.category_id=c.id) or exists(select 1 from sections s where s.category_id=c.id))
  ), rows as (
    select 1 as position,'categories' as entity,id,to_jsonb(c) as row from categories c union all
    select 2,'sections',id,to_jsonb(s) from sections s union all select 3,'tasks',id,to_jsonb(t) from tasks t
  ), cursor as (select coalesce(max(revision),greatest(p_cursor,0)) as revision from page)
  select jsonb_build_object('cursor',cursor.revision::text,
    'has_more',exists(select 1 from public.slate_sync_changes where owner_id=auth.uid() and revision>cursor.revision),
    'changes',coalesce((select jsonb_agg(jsonb_build_object('entity',entity,'row',row) order by position,id) from rows),'[]'::jsonb)) from cursor;
$$;
revoke execute on function public.slate_pull_changes(bigint,integer) from public,anon;
grant execute on function public.slate_pull_changes(bigint,integer) to authenticated;
create or replace function public.slate_schema_version() returns integer language sql stable set search_path='' as $$select 4$$;
commit;
