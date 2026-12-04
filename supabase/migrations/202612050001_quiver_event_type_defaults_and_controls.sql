-- Event classification defaults and an Organizer/Data Mage-only manual event-list control.
-- Rule: an event title containing "non-league" or "non league" is Non League; all other titles default to League.
-- Keep captured source type separate, and never treat the default as a manual override.

create or replace function public.quiver_event_source_details_label() returns trigger
language plpgsql set search_path=pg_catalog,public as $$
begin
  new.updated_at := now();
  if new.manual_override then
    new.shoot_type_source := coalesce(new.shoot_type_source, 'Manual event list');
  end if;
  return new;
end;
$$;

-- Ensure every event has a source-details row, then apply the club's title/default rule.
insert into public.quiver_event_source_details(event_key, shoot_type, shoot_type_source, results_url)
select e.event_key,
       case when (coalesce(e.event_name,'') || ' ' ||
         coalesce((select string_agg(t.title,' ') from jsonb_array_elements_text(coalesce(d.source_event_titles,'[]'::jsonb)) as t(title)),'')) ~* '(^|[^[:alnum:]])non[ -]league([^[:alnum:]]|$)'
         then 'non_league' else 'league' end,
       case when (coalesce(e.event_name,'') || ' ' ||
         coalesce((select string_agg(t.title,' ') from jsonb_array_elements_text(coalesce(d.source_event_titles,'[]'::jsonb)) as t(title)),'')) ~* '(^|[^[:alnum:]])non[ -]league([^[:alnum:]]|$)'
         then 'event title' else 'league default' end,
       e.results_url
from public.quiver_events e
left join public.quiver_event_source_details d using(event_key)
where d.event_key is null
on conflict(event_key) do nothing;

update public.quiver_event_source_details d
set shoot_type = case when
      (coalesce(e.event_name,'') || ' ' ||
       coalesce((select string_agg(t.title,' ') from jsonb_array_elements_text(coalesce(d.source_event_titles,'[]'::jsonb)) as t(title)),'')) ~* '(^|[^[:alnum:]])non[ -]league([^[:alnum:]]|$)'
      then 'non_league' else 'league' end,
    shoot_type_source = case when
      (coalesce(e.event_name,'') || ' ' ||
       coalesce((select string_agg(t.title,' ') from jsonb_array_elements_text(coalesce(d.source_event_titles,'[]'::jsonb)) as t(title)),'')) ~* '(^|[^[:alnum:]])non[ -]league([^[:alnum:]]|$)'
      then 'event title' else 'league default' end,
    manual_reason = null
from public.quiver_events e
where d.event_key=e.event_key
  and not d.manual_override
  and d.shoot_type_source is distinct from 'Data Mage';

create or replace function public.quiver_public_event_types()
returns jsonb language sql stable security definer set search_path=pg_catalog,public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'event_key',event_key,'shoot_type',shoot_type,'manual_override',manual_override,
    'shoot_type_source',shoot_type_source
  ) order by event_key),'[]'::jsonb)
  from public.quiver_event_source_details;
$$;
revoke all on function public.quiver_public_event_types() from public;
grant execute on function public.quiver_public_event_types() to anon,authenticated;

create or replace function public.quiver_set_event_type_manual(p_event_key text,p_shoot_type text)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public,auth as $$
declare current_row public.quiver_event_source_details; before_value jsonb; after_value jsonb;
begin
  if auth.uid() is null or not public.quiver_has_role('organizer') then
    raise exception 'Organizer or Data Mage access required' using errcode='42501';
  end if;
  if p_shoot_type not in ('league','non_league') then
    raise exception 'Event type must be League or Non League' using errcode='22023';
  end if;
  perform 1 from public.quiver_events where event_key=p_event_key for update;
  if not found then raise exception 'Event not found' using errcode='P0002'; end if;
  select * into current_row from public.quiver_event_source_details where event_key=p_event_key for update;
  if found then
    before_value:=jsonb_build_object('shoot_type',current_row.shoot_type,'manual_override',current_row.manual_override,'shoot_type_source',current_row.shoot_type_source);
    update public.quiver_event_source_details
      set shoot_type=p_shoot_type,shoot_type_source='Manual event list',manual_override=true,manual_reason='Manual event list selection'
      where event_key=p_event_key returning * into current_row;
  else
    before_value:=null;
    insert into public.quiver_event_source_details(event_key,shoot_type,shoot_type_source,manual_override,manual_reason)
      values(p_event_key,p_shoot_type,'Manual event list',true,'Manual event list selection')
      returning * into current_row;
  end if;
  after_value:=jsonb_build_object('shoot_type',current_row.shoot_type,'manual_override',current_row.manual_override,'shoot_type_source',current_row.shoot_type_source);
  insert into public.quiver_admin_audit(actor_user_id,action,before_value,after_value)
    values(auth.uid(),'event_type_manual_override',jsonb_build_object('event_key',p_event_key,'value',before_value),
      jsonb_build_object('event_key',p_event_key,'value',after_value,'reason',current_row.manual_reason));
  return after_value || jsonb_build_object('event_key',p_event_key);
end;
$$;
revoke all on function public.quiver_set_event_type_manual(text,text) from public,anon;
grant execute on function public.quiver_set_event_type_manual(text,text) to authenticated;
