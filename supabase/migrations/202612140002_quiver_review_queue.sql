-- Data Mage review queue over quiver.review_items. Shows kinds and facts, never archer names or raw cells.
create function public.quiver_review_queue(p_status text default 'open', p_limit integer default 200) returns jsonb
language plpgsql stable security definer set search_path = pg_catalog, public, quiver as $$
begin
  if auth.uid() is null or not public.quiver_has_role('data_mage') then raise exception 'Data Mage access required'; end if;
  if p_status not in ('open','resolved','dismissed') or p_limit is null or p_limit < 1 or p_limit > 500 then raise exception 'Invalid request'; end if;
  return jsonb_build_object(
    'counts', coalesce((select jsonb_object_agg(kind, n) from (select kind, count(*) n from quiver.review_items where status = p_status group by kind) c), '{}'::jsonb),
    'items', coalesce((select jsonb_agg(to_jsonb(x)) from (
      select r.item_id, r.kind, r.status, r.created_at, ev.event_date, ev.title as event_title,
             r.detail - 'headers' - 'row' as detail
      from quiver.review_items r left join quiver.events ev using (event_id)
      where r.status = p_status order by r.created_at desc limit p_limit) x), '[]'::jsonb));
end $$;

create function public.quiver_resolve_review(p_item uuid, p_status text) returns boolean
language plpgsql security definer set search_path = pg_catalog, public, quiver as $$
begin
  if auth.uid() is null or not public.quiver_has_role('data_mage') then raise exception 'Data Mage access required'; end if;
  if p_status not in ('open','resolved','dismissed') then raise exception 'Invalid status'; end if;
  update quiver.review_items set status = p_status,
    resolved_by = case when p_status = 'open' then null else auth.uid() end,
    resolved_at = case when p_status = 'open' then null else now() end
  where item_id = p_item;
  return found;
end $$;
revoke all on function public.quiver_review_queue(text, integer), public.quiver_resolve_review(uuid, text) from public, anon;
grant execute on function public.quiver_review_queue(text, integer), public.quiver_resolve_review(uuid, text) to authenticated;
