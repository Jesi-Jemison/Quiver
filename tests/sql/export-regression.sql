begin;
insert into auth.users(id,email) values
 ('51000000-0000-0000-0000-000000000001','export-staff@example.invalid'),
 ('51000000-0000-0000-0000-000000000002','export-member@example.invalid');
insert into public.quiver_user_roles(user_id,role) values
 ('51000000-0000-0000-0000-000000000001','organizer'),
 ('51000000-0000-0000-0000-000000000002','member')
on conflict(user_id) do update set role=excluded.role;
insert into public.quiver_events(event_key,event_date,event_name,event_id)
select '__export_'||g,case when g=1 then date '2026-11-01' when g=251 then date '2026-11-30' else date '2026-11-15' end,
 'Export event '||g,g::text from generate_series(1,251) g;
do $$ begin
 if has_function_privilege('anon','public.quiver_staff_export_page(text,date,date,text,integer)','execute') then raise exception 'Anonymous export permitted';end if;
end $$;
set local role authenticated;
select set_config('request.jwt.claim.sub','51000000-0000-0000-0000-000000000002',true);
do $$ begin
 begin perform public.quiver_staff_export_page('events');raise exception 'Member export permitted';
 exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claim.sub','51000000-0000-0000-0000-000000000001',true);
 do $$ declare a jsonb;b jsonb; scoped jsonb; kind text;begin
 a:=public.quiver_staff_export_page('events','2026-11-01','2026-11-30',null,0);
 b:=public.quiver_staff_export_page('events','2026-11-01','2026-11-30',null,250);
 if (a->>'total')::integer<>251 or jsonb_array_length(a->'rows')<>250 or (a->>'next_offset')::integer<>250
    or jsonb_array_length(b->'rows')<>1 or b->>'next_offset' is not null then raise exception 'Export pagination failed';end if;
 scoped:=public.quiver_staff_export_page('events','2026-11-01','2026-11-01',null,0);
 if (scoped->>'total')::integer<>1 then raise exception 'Inclusive start date failed';end if;
 scoped:=public.quiver_staff_export_page('events','2026-11-30','2026-11-30',null,0);
 if (scoped->>'total')::integer<>1 then raise exception 'Inclusive end date failed';end if;
 scoped:=public.quiver_staff_export_page('events',null,null,'__export_251',0);
 if (scoped->>'total')::integer<>1 then raise exception 'Per-event scope failed';end if;
 foreach kind in array array['members','results','scorecards','stages','ends','native_history','milestone_catalogue','classification_catalogue','bow_catalogue','scoring_catalogue','rounds_catalogue','target_faces_catalogue','coverage','calculation_versions'] loop
   scoped:=public.quiver_staff_export_page(kind);
   if scoped->>'kind'<>kind then raise exception 'Export kind failed: %',kind;end if;
 end loop;
 begin perform public.quiver_staff_export_page('unknown');raise exception 'Unknown table permitted';
 exception when invalid_parameter_value then null;end;
end $$;
rollback;
