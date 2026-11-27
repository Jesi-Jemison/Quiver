-- Run as project database owner. Every fixture/change/audit row is rolled back.
-- No fixed member identifiers, emails, service keys or private records in this test.
begin;
do $$
declare actor uuid; r jsonb; k text='__quiver_guarded_admin_regression__'; member_key text; failed boolean;
begin
 select user_id into actor from public.quiver_user_roles where role='data_mage' and account_status<>'suspended' limit 1;
 if actor is null then raise exception 'A Data Mage test actor is required';end if;
 perform set_config('request.jwt.claim.sub',actor::text,true);
 r=public.quiver_prepare_admin_change('quiver_snapshot_meta','save',k,jsonb_build_object('meta_key',k,'meta_value',jsonb_build_object('test',true)));
 failed=false;begin perform public.quiver_commit_admin_change((r->>'request_id')::uuid,r->>'phrase');exception when others then failed=true;end;
 if not failed then raise exception 'Unreviewed save accepted';end if;
 perform public.quiver_review_admin_change((r->>'request_id')::uuid);
 failed=false;begin perform public.quiver_commit_admin_change((r->>'request_id')::uuid,'WRONG');exception when others then failed=true;end;
 if not failed then raise exception 'Incorrect confirmation accepted';end if;
 perform public.quiver_commit_admin_change((r->>'request_id')::uuid,r->>'phrase');
 failed=false;begin perform public.quiver_commit_admin_change((r->>'request_id')::uuid,r->>'phrase');exception when others then failed=true;end;
 if not failed then raise exception 'Used request replay accepted';end if;
 r=public.quiver_prepare_admin_change('quiver_snapshot_meta','save',k,jsonb_build_object('meta_key',k,'meta_value',jsonb_build_object('test',false)));
 perform public.quiver_review_admin_change((r->>'request_id')::uuid);
 update public.quiver_snapshot_meta set meta_value='{"concurrent_change":true}'::jsonb where meta_key=k;
 failed=false;begin perform public.quiver_commit_admin_change((r->>'request_id')::uuid,r->>'phrase');exception when others then failed=true;end;
 if not failed then raise exception 'Stale row overwritten';end if;
 r=public.quiver_prepare_admin_change('quiver_snapshot_meta','save',k,jsonb_build_object('meta_key',k,'meta_value',jsonb_build_object('test',false)));
 perform public.quiver_review_admin_change((r->>'request_id')::uuid);
 perform public.quiver_commit_admin_change((r->>'request_id')::uuid,r->>'phrase');
 r=public.quiver_prepare_admin_change('quiver_snapshot_meta','delete',k,null);
 perform public.quiver_review_admin_change((r->>'request_id')::uuid);
 perform public.quiver_commit_admin_change((r->>'request_id')::uuid,r->>'phrase');
 select member_number into member_key from public.quiver_results limit 1;
 r=public.quiver_prepare_admin_change('quiver_members','delete',member_key,null);
 if not (r->>'blocked')::boolean then raise exception 'Dependent member not blocked';end if;
 perform public.quiver_review_admin_change((r->>'request_id')::uuid);
 failed=false;begin perform public.quiver_commit_admin_change((r->>'request_id')::uuid,r->>'phrase');exception when others then failed=true;end;
 if not failed then raise exception 'Dependent member deleted';end if;
 perform set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000000',true);
 failed=false;begin perform public.quiver_prepare_admin_change('quiver_members','delete',member_key,null);exception when others then failed=true;end;
 if not failed then raise exception 'Member role accepted';end if;
end;$$;
rollback;
select 'PASS: guarded admin regression; all fixture writes rolled back' as validation;
