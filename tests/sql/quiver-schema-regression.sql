begin;
insert into auth.users(id,email) values('76000000-0000-0000-0000-000000000001','qs-mage@example.invalid'),('76000000-0000-0000-0000-000000000002','qs-member@example.invalid');
insert into public.quiver_user_roles(user_id,role) values('76000000-0000-0000-0000-000000000001','data_mage'),('76000000-0000-0000-0000-000000000002','member') on conflict(user_id) do update set role=excluded.role;
insert into public.quiver_members(member_number,name,activity_status) values('976001','Schema Archer One','Active'),('976002','Schema Archer Two','Active');
insert into public.quiver_events(event_key,event_date,event_name,event_id) values('__qs_e1','2025-03-02','Schema fixture one','e1'),('__qs_e2','2026-11-29','Schema fixture two','e2');
insert into public.quiver_results(result_id,event_key,member_number,member_name,event_date,event_name,round_name,score,status,rating,scorecard_url,division,class_name,gender) values
 ('__qs_r1','__qs_e1','976001','Schema Archer One','2025-03-02','Schema fixture one','Sydney',500,'Attended','n/a','https://archersdiary.com/ViewScoresheet.aspx?eid=a&fid=1&aid=900001','Recurve','Open','Male'),
 ('__qs_r2','__qs_e1','976002','Schema Archer Two','2025-03-02','Schema fixture one','Sydney',0,'Registered',null,null,'Compound','Open','Female'),
 ('__qs_r3','__qs_e2','976001','Schema Archer One','2026-11-29','Schema fixture two',null,410,'Attended','12',null,'Recurve','Open','Male');
insert into public.quiver_scorecards(card_id,member_number,member_name,event_key,event_date,event_name,scorecard_url,link_method) values
 ('__qs_c1','976001','Schema Archer One','__qs_e1','2025-03-02','Schema fixture one','https://archersdiary.com/ViewScoresheet.aspx?eid=a&fid=1&aid=900001','fixture');
insert into public.quiver_ends(end_id,card_id,member_number,round_name,end_number,arrow_1,arrow_2,arrow_3,arrow_4,arrow_5,arrow_6,verification) values
 ('__qs_en1','__qs_c1','976001','Sydney',1,'9','9','8','10','X','7','Verified'),('__qs_en2','__qs_c1','976001','Sydney',2,'9','9','9',null,null,null,'Verified');

select quiver.migrate_from_public();
select quiver.migrate_cards_from_public();
do $$ declare r record; begin
 for r in select * from quiver.reconcile() where year in (2025,2026) loop
  if r.difference <> 0 then raise exception 'Reconcile mismatch % %: old % new %', r.year, r.measure, r.old_count, r.new_count; end if;
 end loop;
 if (select count(*) from quiver.entries where legacy_result_id like '__qs_%') <> 3 then raise exception 'entries not migrated'; end if;
 if (select current_state from quiver.entries where legacy_result_id='__qs_r2') <> 'zero_after_event' then raise exception 'zero past event should be zero_after_event'; end if;
 if (select current_state from quiver.entries where legacy_result_id='__qs_r1') <> 'scored' then raise exception 'scored state wrong'; end if;
 if (select source_aid from quiver.entries where legacy_result_id='__qs_r1') <> '900001' then raise exception 'aid not extracted'; end if;
 if (select count(*) from quiver.event_rounds rd join quiver.events e using(event_id) where e.event_key='__qs_e2' and rd.round_label='Unlabelled') <> 1 then raise exception 'unlabelled round not kept'; end if;
 if (select entry_id from quiver.scorecards where card_id='__qs_c1') is null then raise exception 'card not attached to entry'; end if;
 if (select count(*) from quiver.member_aliases where member_number='976001' and status='unconfirmed') < 1 then raise exception 'alias missing'; end if;
end $$;
-- Idempotent: a second run adds nothing.
do $$ declare a jsonb; b jsonb; begin
 a := quiver.migrate_from_public(); b := quiver.migrate_cards_from_public();
 if (a->>'events')::int<>0 or (a->>'entries')::int<>0 or (a->>'entry_states')::int<>0 or (b->>'ends')::int<>0 or (b->>'scorecards')::int<>0 then raise exception 'migration not idempotent: % %', a, b; end if;
end $$;
-- Access: Data Mage reads, members and anon do not.
set local role authenticated;
select set_config('request.jwt.claim.sub','76000000-0000-0000-0000-000000000001',true);
do $$ begin if (select count(*) from quiver.entries)<3 then raise exception 'Data Mage cannot read entries'; end if; end $$;
select set_config('request.jwt.claim.sub','76000000-0000-0000-0000-000000000002',true);
do $$ begin
 if (select count(*) from quiver.entries)<>0 or (select count(*) from quiver.members)<>0 then raise exception 'Member can read pipeline tables'; end if;
 begin perform quiver.migrate_from_public(); raise exception 'Member ran the migration'; exception when insufficient_privilege then null; end;
end $$;
reset role;
set local role anon;
do $$ begin begin perform count(*) from quiver.entries; raise exception 'Anon read entries'; exception when insufficient_privilege then null; end; end $$;
reset role;
rollback;
