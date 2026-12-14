-- Data Mage-only door into the private quiver schema for the entry writer.
create function public.quiver_entry_snapshot(p_event_key text) returns jsonb
language plpgsql stable security definer set search_path = pg_catalog, public, quiver as $$
begin
  if auth.uid() is null or not public.quiver_has_role('data_mage') then raise exception 'Data Mage access required'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'entry_id', en.entry_id, 'round_label', rd.round_label, 'entry_key', en.entry_key, 'source_aid', en.source_aid,
      'archer_name', en.archer_name, 'division', en.division, 'class_name', en.class_name, 'state', en.current_state,
      'total', st.total, 'average', st.average, 'rating', st.rating, 'classification', st.classification,
      'native', st.source_cells -> 'native'))
    from quiver.events ev join quiver.event_rounds rd using (event_id) join quiver.entries en using (round_id)
    left join lateral (select * from quiver.entry_states s where s.entry_id = en.entry_id order by s.observed_on desc, s.state_id desc limit 1) st on true
    where ev.event_key = p_event_key), '[]'::jsonb);
end $$;

create function public.quiver_apply_entry_ops(p_event_key text, p_round_label text, p_table_order integer, p_signature text,
  p_captured_on date, p_capture uuid, p_ops jsonb, p_review jsonb) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public, quiver as $$
declare v_event uuid; v_round uuid; o jsonb; v_entry uuid; v_member text; v_n int; ins int := 0; chg int := 0; rev int := 0;
begin
  if auth.uid() is null or not public.quiver_has_role('data_mage') then raise exception 'Data Mage access required'; end if;
  select event_id into v_event from quiver.events where event_key = p_event_key;
  if v_event is null then raise exception 'Unknown event'; end if;
  select round_id into v_round from quiver.event_rounds where event_id = v_event and round_label = p_round_label order by table_order limit 1;
  if v_round is null then
    insert into quiver.event_rounds (event_id, round_label, table_order, layout_signature) values (v_event, p_round_label, coalesce(p_table_order, 0), p_signature) returning round_id into v_round;
  end if;
  for o in select * from jsonb_array_elements(coalesce(p_ops, '[]'::jsonb)) loop
    if o->>'op' = 'insert' then
      select min(a.member_number), count(distinct a.member_number) into v_member, v_n from quiver.member_aliases a where a.alias_name = lower(btrim(o->>'archer')) and a.status <> 'rejected';
      if v_n <> 1 then v_member := null; end if;
      insert into quiver.entries (round_id, entry_key, source_aid, archer_name, member_number, class_name, division, gender, match_method, current_state)
      values (v_round, coalesce(o->>'adoptKey', o->>'key'), substring(coalesce(o->>'adoptKey', o->>'key') from '^aid:(.+)$'), o->>'archer', v_member, o->>'ageClass', o->>'division', o->>'gender',
              case when v_member is null then 'unmatched' else 'alias' end, o->>'state')
      on conflict (round_id, entry_key) do nothing returning entry_id into v_entry;
      if v_entry is null then continue; end if;
      ins := ins + 1;
    else
      select en.entry_id into v_entry from quiver.entries en join quiver.event_rounds rd using (round_id)
        where rd.event_id = v_event and (en.entry_key = o->>'key' or (en.source_aid is not null and 'aid:' || en.source_aid = o->>'key')
          or (lower(btrim(en.archer_name)) = lower(btrim(o->>'archer')) and coalesce(en.division,'') = coalesce(o->>'division','')
              and coalesce(en.class_name,'') = coalesce(o->>'ageClass','') and en.round_id = v_round))
        order by (en.entry_key = o->>'key') desc limit 1;
      if v_entry is null then rev := rev + 1; insert into quiver.review_items (kind, event_id, detail) values ('entry_not_found', v_event, jsonb_build_object('key', o->>'key')); continue; end if;
      update quiver.entries set current_state = o->>'state',
        entry_key = coalesce(nullif(o->>'adoptKey', ''), case when entry_key like 'legacy:%' then o->>'key' else entry_key end),
        source_aid = coalesce(substring(o->>'adoptKey' from '^aid:(.+)$'), source_aid)
      where entry_id = v_entry;
      chg := chg + 1;
    end if;
    insert into quiver.entry_states (entry_id, state, observed_on, capture_id, total, average, rating, classification, source_cells)
    values (v_entry, o->>'state', p_captured_on, p_capture, nullif(o->>'total','')::numeric, nullif(o->>'average','')::numeric, o->>'rating', o->>'classification', jsonb_build_object('native', o->'native', 'reason', o->>'reason'))
    on conflict (entry_id, state, observed_on) do update set total = excluded.total, average = excluded.average, rating = excluded.rating,
      classification = excluded.classification, source_cells = excluded.source_cells, capture_id = excluded.capture_id;
  end loop;
  for o in select * from jsonb_array_elements(coalesce(p_review, '[]'::jsonb)) loop
    insert into quiver.review_items (kind, event_id, detail) values (coalesce(o->>'code', 'review'), v_event, o - 'code'); rev := rev + 1;
  end loop;
  if p_capture is not null then
    insert into quiver.runs (mode, finished_at, status, summary)
    values ('routine', now(), 'ok', jsonb_build_object('applied_capture', p_capture, 'round', p_round_label, 'inserted', ins, 'changed', chg, 'review', rev));
  end if;
  return jsonb_build_object('inserted', ins, 'changed', chg, 'review', rev);
end $$;
revoke all on function public.quiver_entry_snapshot(text), public.quiver_apply_entry_ops(text, text, integer, text, date, uuid, jsonb, jsonb) from public, anon;
grant execute on function public.quiver_entry_snapshot(text), public.quiver_apply_entry_ops(text, text, integer, text, date, uuid, jsonb, jsonb) to authenticated;

-- Parsed results observations that the entry writer has not applied yet (oldest first, so history replays in order).
create function public.quiver_unapplied_results(p_limit integer default 20) returns jsonb
language plpgsql stable security definer set search_path = pg_catalog, public, quiver as $$
begin
  if auth.uid() is null or not public.quiver_has_role('data_mage') then raise exception 'Data Mage access required'; end if;
  if p_limit is null or p_limit < 1 or p_limit > 100 then raise exception 'Invalid batch'; end if;
  return coalesce((select jsonb_agg(to_jsonb(x)) from (
    select o.capture_id, ev.event_key, ev.event_date, o.observed_at, (o.observed_at at time zone 'Australia/Sydney')::date as captured_on,
           o.document -> 'parsed' as parsed, o.status
    from public.quiver_capture_observations o
    join public.quiver_captures c using (capture_id)
    join quiver.events ev on lower(ev.source_event_id) = lower(c.source_event_id) or lower(ev.source_event_id) = '0' || lower(c.source_event_id)
    where c.kind = 'results' and o.status in ('ok','shell') and o.parser_version = 'quiver-results-3'
      and not exists (select 1 from quiver.runs r where r.summary ->> 'applied_capture' = o.capture_id::text)
    order by o.observed_at, o.capture_id limit p_limit) x), '[]'::jsonb);
end $$;
revoke all on function public.quiver_unapplied_results(integer) from public, anon;
grant execute on function public.quiver_unapplied_results(integer) to authenticated;
