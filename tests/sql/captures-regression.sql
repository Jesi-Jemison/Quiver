begin;
insert into auth.users(id,email) values('75000000-0000-0000-0000-000000000001','cap-mage@example.invalid'),('75000000-0000-0000-0000-000000000002','cap-member@example.invalid');
insert into public.quiver_user_roles(user_id,role) values('75000000-0000-0000-0000-000000000001','data_mage'),('75000000-0000-0000-0000-000000000002','member') on conflict(user_id) do update set role=excluded.role;
set local role authenticated;
select set_config('request.jwt.claim.sub','75000000-0000-0000-0000-000000000001',true);
insert into public.quiver_captures(url,kind,sha256,byte_size,storage_path) values('https://archersdiary.com/ViewResults.aspx?id=0x','results',repeat('a',64),10,'results/'||repeat('a',64)||'.html');
do $$ begin if (select count(*) from public.quiver_captures)<>1 then raise exception 'Data Mage cannot read captures'; end if; end $$;
select set_config('request.jwt.claim.sub','75000000-0000-0000-0000-000000000002',true);
do $$ begin
 if (select count(*) from public.quiver_captures)<>0 then raise exception 'Member can read captures'; end if;
 begin insert into public.quiver_captures(url,kind,sha256,byte_size,storage_path) values('u','results',repeat('b',64),1,'p'); raise exception 'Member inserted a capture'; exception when insufficient_privilege or check_violation then null; end;
end $$;
reset role;
set local role anon;
do $$ begin begin perform count(*) from public.quiver_captures; raise exception 'Anon read captures'; exception when insufficient_privilege then null; end; end $$;
reset role;
rollback;
