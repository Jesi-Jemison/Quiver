create table public.quiver_source_award_evidence(
 evidence_id text primary key,member_number text not null references public.quiver_members(member_number),source_member_id text not null,
 category text not null check(category in ('target_award','all_gold','perfect','classification_history','record','field_pin')),
 label text not null,event_key text references public.quiver_events(event_key),event_title text,round_name text,score numeric,
 issued_text text,issued_date date,issued_year integer,issued_confirmed boolean,record_date date,
 capture_sha256 text not null check(capture_sha256 ~ '^[a-f0-9]{64}$'),parser_version text not null,
 source_table text not null,source_cells jsonb not null,source_links jsonb not null,captured_at timestamptz not null default now()
);
alter table public.quiver_source_award_evidence enable row level security;
revoke all on public.quiver_source_award_evidence from anon,authenticated;
create function public.quiver_capture_award_evidence(p_member text,p_source_member text,p_sha text,p_rows jsonb) returns jsonb
language plpgsql security definer set search_path=pg_catalog,public,auth as $$
declare item jsonb;r public.quiver_source_award_evidence;n integer:=0;begin
 if auth.uid() is null or not public.quiver_has_role('data_mage') then raise exception 'Data Mage required' using errcode='42501';end if;
 if jsonb_typeof(p_rows)<>'array' or jsonb_array_length(p_rows)>500 or p_source_member!~'^[0-9]+$' then raise exception 'Invalid award batch';end if;
 if not exists(select 1 from storage.objects where bucket_id='quiver-source-archive' and name='captures/'||p_sha||'.html') then raise exception 'Archived source required';end if;
 for item in select value from jsonb_array_elements(p_rows) loop
  r:=jsonb_populate_record(null::public.quiver_source_award_evidence,item);
  if r.member_number is distinct from p_member or r.source_member_id is distinct from p_source_member or r.capture_sha256 is distinct from p_sha then raise exception 'Award identity differs';end if;
  r.captured_at:=now();
  insert into public.quiver_source_award_evidence select r.* on conflict(evidence_id) do nothing;n:=n+1;
 end loop;
 insert into public.quiver_admin_audit(actor_user_id,action,after_value) values(auth.uid(),'source_award_history_capture',jsonb_build_object('member_number',p_member,'source_member_id',p_source_member,'capture_sha256',p_sha,'rows',n));
 return jsonb_build_object('rows',n);
end $$;
revoke all on function public.quiver_capture_award_evidence(text,text,text,jsonb) from public,anon;
grant execute on function public.quiver_capture_award_evidence(text,text,text,jsonb) to authenticated;
create function public.quiver_event_award_evidence(p_event text) returns jsonb language plpgsql stable security definer set search_path=pg_catalog,public as $$
begin
 if nullif(p_event,'') is null or length(p_event)>400 then raise exception 'Event required';end if;
 return coalesce((select jsonb_agg(jsonb_build_object('member_number',a.member_number,'member_name',m.name,'category',a.category,'label',a.label,'round_name',a.round_name,'score',a.score,'issued_date',a.issued_date,'issued_year',a.issued_year,'issued_confirmed',a.issued_confirmed)) from public.quiver_source_award_evidence a join public.quiver_members m using(member_number) where a.event_key=p_event and a.category<>'record'),'[]'::jsonb);
end $$;
revoke all on function public.quiver_event_award_evidence(text) from public;
grant execute on function public.quiver_event_award_evidence(text) to anon,authenticated;
