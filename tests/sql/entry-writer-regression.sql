begin;
insert into auth.users(id,email) values('77000000-0000-0000-0000-000000000001','ew-mage@example.invalid'),('77000000-0000-0000-0000-000000000002','ew-member@example.invalid');
insert into public.quiver_user_roles(user_id,role) values('77000000-0000-0000-0000-000000000001','data_mage'),('77000000-0000-0000-0000-000000000002','member') on conflict(user_id) do update set role=excluded.role;
insert into public.quiver_members(member_number,name,activity_status) values('977001','Writer Archer One','Active');
insert into public.quiver_events(event_key,event_date,event_name,event_id) values('__ew_e1','2026-11-29','Writer fixture','ew1');
insert into public.quiver_results(result_id,event_key,member_number,member_name,event_date,event_name,round_name,score,status,rating,division,class_name,gender) values
 ('__ew_r1','__ew_e1','977001','Writer Archer One','2026-11-29','Writer fixture','Sydney',0,'Registered',null,'Recurve','Open','Male');
select quiver.migrate_from_public();
set local role authenticated;
select set_config('request.jwt.claim.sub','77000000-0000-0000-0000-000000000001',true);
do $$ declare snap jsonb; r jsonb; begin
 snap := public.quiver_entry_snapshot('__ew_e1');
 if jsonb_array_length(snap) <> 1 then raise exception 'snapshot should hold the migrated entry'; end if;
 -- a brand new entry whose name matches a member alias, plus the existing one gaining a score and an aid
 r := public.quiver_apply_entry_ops('__ew_e1','Sydney',0,'sig','2026-11-29',null,
   '[{"op":"insert","key":"fp:writer archer two|recurve|sydney|open","state":"entered","archer":"Writer Archer Two","division":"Recurve","ageClass":"Open","native":{"total":0}},
     {"op":"state","key":"fp:writer archer one|recurve|sydney|open","adoptKey":"aid:555","state":"scored","archer":"Writer Archer One","division":"Recurve","ageClass":"Open","total":412,"rating":"12","native":{"total":412}}]'::jsonb,
   '[{"code":"duplicate_entry","key":"x"}]'::jsonb);
 if (r->>'inserted')::int <> 1 or (r->>'changed')::int <> 1 or (r->>'review')::int <> 1 then raise exception 'unexpected counts %', r; end if;
 if (select count(*) from quiver.entries en join quiver.event_rounds rd using(round_id) join quiver.events e using(event_id) where e.event_key='__ew_e1') <> 2 then raise exception 'entry count'; end if;
 if (select current_state||source_aid from quiver.entries where legacy_result_id='__ew_r1') <> 'scored555' then raise exception 'adopt aid / state failed'; end if;
 if (select count(*) from quiver.entries where archer_name='Writer Archer Two' and member_number is null and current_state='entered') <> 1 then raise exception 'unmatched insert wrong'; end if;
 -- replay is idempotent for states
 r := public.quiver_apply_entry_ops('__ew_e1','Sydney',0,'sig','2026-11-29',null,
   '[{"op":"state","key":"aid:555","state":"scored","archer":"Writer Archer One","division":"Recurve","ageClass":"Open","total":412,"rating":"12","native":{"total":412}}]'::jsonb,'[]'::jsonb);
 if (select count(*) from quiver.entry_states s join quiver.entries en using(entry_id) where en.legacy_result_id='__ew_r1' and s.state='scored') <> 1 then raise exception 'replay duplicated state'; end if;
end $$;
do $$ begin
 if (select count(*) from quiver.runs where summary ? 'applied_capture')<>0 then raise exception 'unexpected run'; end if;
end $$;
select set_config('request.jwt.claim.sub','77000000-0000-0000-0000-000000000002',true);
do $$ begin
 begin perform public.quiver_entry_snapshot('__ew_e1'); raise exception 'member read snapshot'; exception when others then if sqlerrm like 'member read%' then raise; end if; end;
 begin perform public.quiver_apply_entry_ops('__ew_e1','Sydney',0,'s','2026-11-29',null,'[]','[]'); raise exception 'member wrote'; exception when others then if sqlerrm like 'member wrote' then raise; end if; end;
end $$;
reset role;
set local role anon;
do $$ begin begin perform public.quiver_entry_snapshot('x'); raise exception 'anon ran snapshot'; exception when insufficient_privilege then null; end; end $$;
reset role;
rollback;
