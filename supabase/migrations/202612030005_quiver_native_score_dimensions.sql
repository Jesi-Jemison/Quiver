-- Actual arrow performance is separate from an adjusted handicap total.
alter table public.quiver_result_source_details add column source_actual_score numeric,add column source_adjusted_total numeric,add column source_handicap numeric,add column source_allowance numeric,add column recorded_score_kind text check(recorded_score_kind in ('actual','adjusted_total'));
create or replace function public.quiver_enrich_source_event(p_event text,p_sha text,p_rows jsonb) returns jsonb
language plpgsql security definer set search_path=pg_catalog,public,auth as $$
declare item jsonb;r public.quiver_results;d public.quiver_result_source_details;before_rows jsonb:='[]';n integer:=0;
begin
 if auth.uid() is null or not public.quiver_has_role('data_mage') then raise exception 'Data Mage required' using errcode='42501';end if;
 if p_sha !~ '^[0-9a-f]{64}$' or jsonb_typeof(p_rows)<>'array' or jsonb_array_length(p_rows)>100 then raise exception 'Invalid enrichment batch';end if;
 if not exists(select 1 from storage.objects where bucket_id='quiver-source-archive' and name='captures/'||p_sha||'.html') then raise exception 'Archived source capture required';end if;
 perform pg_advisory_xact_lock(hashtextextended('enrich:'||p_event,0));
 if (select count(distinct x->>'result_id') from jsonb_array_elements(p_rows)x)<>jsonb_array_length(p_rows) then raise exception 'Duplicate result';end if;
 for item in select value from jsonb_array_elements(p_rows) loop
  select * into r from public.quiver_results where result_id=item->>'result_id' and event_key=p_event for update;
  if not found or r.score is distinct from (item->>'expected_score')::numeric or r.round_name is distinct from item->>'expected_round' or r.division is distinct from item->>'expected_bow' then raise exception 'Source identity or score changed';end if;
  if public.quiver_canonical_source(r.scorecard_url) is distinct from public.quiver_canonical_source(item->>'scorecard_url') then raise exception 'Exact scorecard identity required';end if;
  before_rows:=before_rows||jsonb_build_array(jsonb_build_object('result',to_jsonb(r),'details',(select to_jsonb(s) from quiver_result_source_details s where s.result_id=r.result_id)));
  update public.quiver_results set average=coalesce(average,(item->>'average')::numeric),rating=coalesce(nullif(rating,''),item->>'rating'),gmb_percent=coalesce(gmb_percent,(item->>'gmb_percent')::numeric),classification=coalesce(nullif(classification,''),item->>'classification') where result_id=r.result_id;
  d:=jsonb_populate_record(null::public.quiver_result_source_details,item->'details');
  if d.result_id is distinct from r.result_id then raise exception 'Result detail identity differs';end if;
  insert into public.quiver_result_source_details select d.* on conflict(result_id) do nothing;
  update public.quiver_result_source_details set source_actual_score=coalesce(source_actual_score,d.source_actual_score),source_adjusted_total=coalesce(source_adjusted_total,d.source_adjusted_total),source_handicap=coalesce(source_handicap,d.source_handicap),source_allowance=coalesce(source_allowance,d.source_allowance),recorded_score_kind=coalesce(recorded_score_kind,d.recorded_score_kind),source_rank=coalesce(source_rank,d.source_rank),source_rank_scope=coalesce(source_rank_scope,d.source_rank_scope) where result_id=r.result_id;
  n:=n+1;
 end loop;
 insert into public.quiver_admin_audit(actor_user_id,action,before_value,after_value) values(auth.uid(),'historical_source_enrichment',before_rows,jsonb_build_object('event_key',p_event,'capture_sha256',p_sha,'rows',p_rows));
 return jsonb_build_object('matched',n);
end $$;
revoke all on function public.quiver_enrich_source_event(text,text,jsonb) from public,anon;
grant execute on function public.quiver_enrich_source_event(text,text,jsonb) to authenticated;

create or replace function public.quiver_enrich_card_stages(p_card text,p_sha text,p_stages jsonb) returns jsonb
language plpgsql security definer set search_path=pg_catalog,public,auth as $$
declare s public.quiver_scorecard_stages;item jsonb;n integer:=0;begin
 if auth.uid() is null or not public.quiver_has_role('data_mage') then raise exception 'Data Mage required' using errcode='42501';end if;
 if p_sha !~ '^[0-9a-f]{64}$' or jsonb_typeof(p_stages)<>'array' or jsonb_array_length(p_stages)<1 or jsonb_array_length(p_stages)>12 then raise exception 'Invalid stage batch';end if;
 if not exists(select 1 from storage.objects where bucket_id='quiver-source-archive' and name='captures/'||p_sha||'.html') then raise exception 'Archived source required';end if;
 perform 1 from public.quiver_scorecards where card_id=p_card for update;if not found then raise exception 'Existing scorecard required';end if;
 if exists(select 1 from public.quiver_scorecard_stages where card_id=p_card) then return jsonb_build_object('stages',0,'already_present',true);end if;
 for item in select value from jsonb_array_elements(p_stages) loop
  s:=jsonb_populate_record(null::public.quiver_scorecard_stages,item);
  if s.card_id is distinct from p_card or s.stage_index<>n+1 or s.distance_m is null or nullif(s.target_face_raw,'') is null then raise exception 'Invalid ordered stage identity';end if;
  insert into public.quiver_scorecard_stages select s.*;n:=n+1;
 end loop;
 insert into public.quiver_admin_audit(actor_user_id,action,after_value) values(auth.uid(),'historical_stage_enrichment',jsonb_build_object('card_id',p_card,'capture_sha256',p_sha,'stages',p_stages));
 return jsonb_build_object('stages',n);
end $$;
revoke all on function public.quiver_enrich_card_stages(text,text,jsonb) from public,anon;
grant execute on function public.quiver_enrich_card_stages(text,text,jsonb) to authenticated;
