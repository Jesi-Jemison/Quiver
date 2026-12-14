begin;
insert into auth.users(id,email) values('78000000-0000-0000-0000-000000000001','rq-mage@example.invalid'),('78000000-0000-0000-0000-000000000002','rq-member@example.invalid');
insert into public.quiver_user_roles(user_id,role) values('78000000-0000-0000-0000-000000000001','data_mage'),('78000000-0000-0000-0000-000000000002','member') on conflict(user_id) do update set role=excluded.role;
insert into quiver.review_items(kind,detail) values('score_removed','{"key":"aid:1","row":{"archer":"Secret Name"}}'),('duplicate_entry','{"key":"fp:x"}');
set local role authenticated;
select set_config('request.jwt.claim.sub','78000000-0000-0000-0000-000000000001',true);
do $$ declare q jsonb; id uuid; begin
 q := public.quiver_review_queue('open', 50);
 if jsonb_array_length(q->'items') <> 2 or (q->'counts'->>'score_removed')::int <> 1 then raise exception 'queue wrong %', q; end if;
 if q::text like '%Secret Name%' then raise exception 'queue leaked a name'; end if;
 id := (q->'items'->0->>'item_id')::uuid;
 if not public.quiver_resolve_review(id, 'resolved') then raise exception 'resolve failed'; end if;
 if jsonb_array_length(public.quiver_review_queue('open', 50)->'items') <> 1 then raise exception 'resolved item still open'; end if;
 if (select resolved_by from quiver.review_items where item_id = id) is null then raise exception 'resolver not recorded'; end if;
end $$;
select set_config('request.jwt.claim.sub','78000000-0000-0000-0000-000000000002',true);
do $$ begin
 begin perform public.quiver_review_queue('open', 5); raise exception 'member read queue'; exception when others then if sqlerrm like 'member read%' then raise; end if; end;
 begin perform public.quiver_resolve_review(gen_random_uuid(), 'resolved'); raise exception 'member resolved'; exception when others then if sqlerrm like 'member resolved' then raise; end if; end;
end $$;
reset role;
set local role anon;
do $$ begin begin perform public.quiver_review_queue('open', 5); raise exception 'anon read queue'; exception when insufficient_privilege then null; end; end $$;
reset role;
rollback;
