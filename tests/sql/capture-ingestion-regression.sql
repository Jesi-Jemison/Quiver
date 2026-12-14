begin;
insert into auth.users(id,email) values('77000000-0000-0000-0000-000000000001','capture-mage@example.invalid'),('77000000-0000-0000-0000-000000000002','capture-member@example.invalid');
insert into public.quiver_user_roles(user_id,role) values('77000000-0000-0000-0000-000000000001','data_mage'),('77000000-0000-0000-0000-000000000002','member') on conflict(user_id) do update set role=excluded.role;
insert into public.quiver_captures(capture_id,url,kind,sha256,byte_size,storage_path,fetched_at) values
('77000000-0000-0000-0000-000000000011','https://archersdiary.com/ViewResults.aspx?id=fixture','results',repeat('a',64),10,'results/a.html','2026-12-01'),
('77000000-0000-0000-0000-000000000012','https://archersdiary.com/ViewResults.aspx?id=fixture','results',repeat('b',64),10,'results/b.html','2026-12-02');
update public.quiver_captures set last_fetched_at=fetched_at where capture_id::text like '77000000%';
set local role authenticated;
select set_config('request.jwt.claim.sub','77000000-0000-0000-0000-000000000001',true);
do $$ declare d jsonb:='{"adapter_version":"quiver-capture-adapter-1","parser_version":"quiver-results-3","status":"ok","parsed":{"tables":[]}}';r jsonb;
begin
 r:=public.quiver_record_capture_parse('77000000-0000-0000-0000-000000000011',d,'2026-12-01');
 if r->>'replayed'<>'false' then raise exception 'first parse missing';end if;
 r:=public.quiver_record_capture_parse('77000000-0000-0000-0000-000000000011',d,'2026-12-01');
 if r->>'replayed'<>'true' then raise exception 'replay not idempotent';end if;
 r:=public.quiver_record_capture_parse('77000000-0000-0000-0000-000000000012',jsonb_set(d,'{parsed}','{"tables":[{"signature":"changed","rows":[]}]}'),'2026-12-02');
 if r->>'changed'<>'true' then raise exception 'correction missing';end if;
 if (select count(*) from public.quiver_capture_observations where capture_id::text like '77000000%')<>2 then raise exception 'observations missing';end if;
 if not exists(select 1 from quiver.review_items where detail->>'capture_id'='77000000-0000-0000-0000-000000000012') then raise exception 'correction not reviewable';end if;
end $$;
do $$ declare stamp timestamptz; r jsonb;
begin
 perform public.quiver_note_capture_fetch('77000000-0000-0000-0000-000000000011');
 select last_fetched_at into stamp from public.quiver_captures where capture_id='77000000-0000-0000-0000-000000000011';
 r:=public.quiver_record_capture_parse('77000000-0000-0000-0000-000000000011','{"adapter_version":"quiver-capture-adapter-1","parser_version":"quiver-results-3","status":"ok","parsed":{"tables":[]}}',stamp);
 if r->>'changed'<>'true' then raise exception 'A-B-A source reversion lost';end if;
 begin
 perform public.quiver_record_capture_parse('77000000-0000-0000-0000-000000000011','{}','2026-12-01');
 raise exception 'stale observation accepted';
 exception when raise_exception then if sqlerrm='stale observation accepted' then raise;end if;end;
end $$;
select set_config('request.jwt.claim.sub','77000000-0000-0000-0000-000000000002',true);
do $$ begin
 if exists(select 1 from public.quiver_capture_observations) then raise exception 'Member can read captures';end if;
 begin perform public.quiver_pending_captures();raise exception 'Member called worker';exception when raise_exception then if sqlerrm='Member called worker' then raise;end if;end;
end $$;
reset role;
set local role anon;
do $$ begin
 if has_function_privilege('anon','public.quiver_pending_captures(integer,text)','execute') then raise exception 'anon can run worker';end if;
 if has_table_privilege('anon','public.quiver_capture_observations','select') then raise exception 'anon read granted';end if;
end $$;
reset role;
rollback;
