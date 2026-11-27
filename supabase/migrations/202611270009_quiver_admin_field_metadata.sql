create or replace function public.quiver_admin_columns(p_table text) returns jsonb
language plpgsql security definer set search_path=pg_catalog,public as $$
declare result jsonb;
begin
 if auth.uid() is null or not public.quiver_has_role('data_mage') then raise exception 'Data Mage access required';end if;
 if public.quiver_admin_table_key(p_table) is null then raise exception 'Table is not editable';end if;
 select jsonb_agg(jsonb_build_object('name',column_name,'type',data_type,'nullable',is_nullable='YES','has_default',column_default is not null or is_identity='YES') order by ordinal_position)
 into result from information_schema.columns where table_schema='public' and table_name=p_table;
 return result;
end;$$;
revoke all on function public.quiver_admin_columns(text) from public;
grant execute on function public.quiver_admin_columns(text) to authenticated;
