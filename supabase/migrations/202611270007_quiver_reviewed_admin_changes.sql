-- Additive Quiver-only administration. No swfa source records are changed.
create table if not exists public.quiver_admin_change_requests (
  request_id uuid primary key default gen_random_uuid(),
  actor_user_id uuid not null references auth.users(id),
  table_name text not null, key_name text not null, key_value text not null,
  operation text not null check(operation in ('save','delete')),
  before_row jsonb, proposed_row jsonb, dependencies jsonb not null,
  reviewed boolean not null default false,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now()+interval '10 minutes',
  committed_at timestamptz
);
alter table public.quiver_admin_change_requests enable row level security;
revoke all on public.quiver_admin_change_requests from anon,authenticated;

create or replace function public.quiver_admin_table_key(p_table text) returns text
language sql immutable set search_path=pg_catalog as $$
 select case p_table
 when 'quiver_snapshot_meta' then 'meta_key' when 'quiver_members' then 'member_number'
 when 'quiver_events' then 'event_key' when 'quiver_results' then 'result_id'
 when 'quiver_scorecards' then 'card_id' when 'quiver_ends' then 'end_id'
 when 'quiver_milestones' then 'evidence_id' when 'quiver_milestone_catalogue' then 'milestone_id'
 when 'quiver_coverage' then 'year' when 'quiver_growth_monthly' then 'month'
 when 'quiver_growth_yearly' then 'year' when 'quiver_source_urls' then 'source_id'
 when 'quiver_data_quality' then 'issue_id' when 'quiver_user_archers' then 'user_id' end;
$$;
revoke all on function public.quiver_admin_table_key(text) from public;

create or replace function public.quiver_admin_dependencies(p_table text,p_key text) returns jsonb
language plpgsql security definer set search_path=pg_catalog,public as $$
declare dependency record; n bigint; answer jsonb='[]'::jsonb; pk text;
begin
 if auth.uid() is null or not public.quiver_has_role('data_mage') then raise exception 'Data Mage access required';end if;
 pk=public.quiver_admin_table_key(p_table);if pk is null then raise exception 'Table is not editable';end if;
 for dependency in
   select ns.nspname as schema_name,cl.relname as table_name,a.attname as column_name,c.confdeltype
   from pg_constraint c join pg_class cl on cl.oid=c.conrelid join pg_namespace ns on ns.oid=cl.relnamespace
   join pg_attribute a on a.attrelid=c.conrelid and a.attnum=c.conkey[1]
   where c.contype='f' and c.confrelid=format('public.%I',p_table)::regclass
 loop
   execute format('select count(*) from %I.%I where %I::text=$1',dependency.schema_name,dependency.table_name,dependency.column_name) into n using p_key;
   if n>0 then answer=answer||jsonb_build_array(jsonb_build_object('table',dependency.schema_name||'.'||dependency.table_name,'field',dependency.column_name,'count',n,'on_delete',case dependency.confdeltype when 'c' then 'cascade' when 'n' then 'set null' else 'restrict' end));end if;
 end loop;
 return answer;
end;$$;
revoke all on function public.quiver_admin_dependencies(text,text) from public;
grant execute on function public.quiver_admin_dependencies(text,text) to authenticated;

create or replace function public.quiver_prepare_admin_change(p_table text,p_operation text,p_key text,p_row jsonb default null) returns jsonb
language plpgsql security definer set search_path=pg_catalog,public as $$
declare pk text; current_row jsonb; deps jsonb; req uuid; fields jsonb;
begin
 if auth.uid() is null or not public.quiver_has_role('data_mage') then raise exception 'Data Mage access required';end if;
 pk=public.quiver_admin_table_key(p_table);
 if pk is null or p_operation not in ('save','delete') then raise exception 'Unsupported change';end if;
 if nullif(p_key,'') is null then raise exception 'Primary key required';end if;
 execute format('select to_jsonb(t) from public.%I t where %I::text=$1',p_table,pk) into current_row using p_key;
 if p_operation='delete' and current_row is null then raise exception 'Record no longer exists';end if;
 if p_operation='save' then
   if jsonb_typeof(p_row) is distinct from 'object' or p_row->>pk is distinct from p_key then raise exception 'Row and primary key must match';end if;
   if exists(select 1 from jsonb_object_keys(p_row) f where not exists(select 1 from information_schema.columns c where c.table_schema='public' and c.table_name=p_table and c.column_name=f)) then raise exception 'Unknown database column';end if;
   -- Validate field types before offering a review. Missing fields keep defaults on inserts.
   execute format('select to_jsonb(jsonb_populate_record(null::public.%I,$1))',p_table) into fields using p_row;
 end if;
 deps=public.quiver_admin_dependencies(p_table,p_key);
 insert into public.quiver_admin_change_requests(actor_user_id,table_name,key_name,key_value,operation,before_row,proposed_row,dependencies)
 values(auth.uid(),p_table,pk,p_key,p_operation,current_row,p_row,deps) returning request_id into req;
 return jsonb_build_object('request_id',req,'before',current_row,'after',p_row,'dependencies',deps,'blocked',p_operation='delete' and jsonb_array_length(deps)>0,'phrase',upper(p_operation)||' '||p_table||':'||p_key);
end;$$;
revoke all on function public.quiver_prepare_admin_change(text,text,text,jsonb) from public;
grant execute on function public.quiver_prepare_admin_change(text,text,text,jsonb) to authenticated;

create or replace function public.quiver_review_admin_change(p_request uuid) returns void
language plpgsql security definer set search_path=pg_catalog,public as $$
begin
 if auth.uid() is null or not public.quiver_has_role('data_mage') then raise exception 'Data Mage access required';end if;
 update public.quiver_admin_change_requests set reviewed=true where request_id=p_request and actor_user_id=auth.uid() and expires_at>now() and committed_at is null;
 if not found then raise exception 'Review expired; start again';end if;
end;$$;
revoke all on function public.quiver_review_admin_change(uuid) from public;
grant execute on function public.quiver_review_admin_change(uuid) to authenticated;

create or replace function public.quiver_commit_admin_change(p_request uuid,p_confirmation text) returns jsonb
language plpgsql security definer set search_path=pg_catalog,public as $$
declare req public.quiver_admin_change_requests; current_row jsonb; after_row jsonb; deps jsonb; columns_sql text; values_sql text; updates_sql text;
begin
 if auth.uid() is null or not public.quiver_has_role('data_mage') then raise exception 'Data Mage access required';end if;
 select * into req from public.quiver_admin_change_requests where request_id=p_request and actor_user_id=auth.uid() for update;
 if not found or not req.reviewed or req.committed_at is not null or req.expires_at<=now() then raise exception 'Reviewed change expired or already used';end if;
 if p_confirmation is distinct from upper(req.operation)||' '||req.table_name||':'||req.key_value then raise exception 'Confirmation phrase does not match';end if;
 execute format('select to_jsonb(t) from public.%I t where %I::text=$1 for update',req.table_name,req.key_name) into current_row using req.key_value;
 if current_row is distinct from req.before_row then raise exception 'Record changed since review; refresh and start again';end if;
 deps=public.quiver_admin_dependencies(req.table_name,req.key_value);
 if req.operation='delete' then
   if jsonb_array_length(deps)>0 then raise exception 'Deletion blocked: resolve dependent records first';end if;
   execute format('delete from public.%I where %I::text=$1',req.table_name,req.key_name) using req.key_value;
 else
   select string_agg(format('%I',f),',' order by f),string_agg(format('r.%I',f),',' order by f),string_agg(format('%I=r.%I',f,f),',' order by f)
   into columns_sql,values_sql,updates_sql from jsonb_object_keys(req.proposed_row) f;
   if current_row is null then
     execute format('insert into public.%I (%s) select %s from jsonb_populate_record(null::public.%I,$1) r returning to_jsonb(%I.*)',req.table_name,columns_sql,values_sql,req.table_name,req.table_name) into after_row using req.proposed_row;
   else
     execute format('update public.%I t set %s from jsonb_populate_record(null::public.%I,$1) r where t.%I::text=$2 returning to_jsonb(t)',req.table_name,updates_sql,req.table_name,req.key_name) into after_row using req.proposed_row,req.key_value;
   end if;
 end if;
 insert into public.quiver_admin_audit(actor_user_id,action,before_value,after_value) values(auth.uid(),'database_'||req.operation,jsonb_build_object('table',req.table_name,'row',req.before_row,'dependencies',deps),jsonb_build_object('table',req.table_name,'row',after_row));
 update public.quiver_admin_change_requests set committed_at=now() where request_id=p_request;
 return jsonb_build_object('saved',true,'row',after_row);
end;$$;
revoke all on function public.quiver_commit_admin_change(uuid,text) from public;
grant execute on function public.quiver_commit_admin_change(uuid,text) to authenticated;

-- Prevent browser REST DELETE from bypassing the typed-confirmation RPC.
do $$declare t text;begin
 foreach t in array array['quiver_snapshot_meta','quiver_members','quiver_events','quiver_results','quiver_scorecards','quiver_ends','quiver_milestones','quiver_milestone_catalogue','quiver_coverage','quiver_growth_monthly','quiver_growth_yearly','quiver_source_urls','quiver_data_quality','quiver_user_archers'] loop
  execute format('drop policy if exists quiver_require_reviewed_delete on public.%I',t);
  execute format('create policy quiver_require_reviewed_delete on public.%I as restrictive for delete to authenticated using (false)',t);
 end loop;
end;$$;
