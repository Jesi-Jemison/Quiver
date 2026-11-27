-- Scope the singleton calculation-state update. Milestone catalogue updates
-- (including icon changes) fire this invalidation trigger and previously failed
-- because PostgreSQL rejects an UPDATE without a WHERE clause.
create or replace function public.quiver_enqueue_recalculation() returns trigger
language plpgsql security definer set search_path=pg_catalog,public as $$
declare v bigint; r jsonb;
begin
 r=case when tg_op='DELETE' then to_jsonb(old) else to_jsonb(new) end;
 update public.quiver_calculation_state
   set source_version=source_version+1
   where singleton is true
   returning source_version into v;
 if not found then
   raise exception 'Quiver calculation state singleton row is missing';
 end if;
 insert into public.quiver_recalculation_jobs(source_version,affected)
 values(v,jsonb_build_object('table',tg_table_name,'member_number',r->>'member_number','event_key',r->>'event_key'))
 on conflict(source_version,calculation_version) do nothing;
 return null;
end;
$$;
