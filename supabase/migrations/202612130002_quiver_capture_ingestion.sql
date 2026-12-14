alter table public.quiver_captures add column last_fetched_at timestamptz;
update public.quiver_captures set last_fetched_at=fetched_at;
alter table public.quiver_captures alter column last_fetched_at set not null;
alter table public.quiver_captures alter column last_fetched_at set default clock_timestamp();
-- Private parsed observations. Existing dashboard/source facts are never overwritten.
-- Immutable captures retain all raw bytes; every parser revision gets its own observation.
create table public.quiver_capture_observations (
  capture_id uuid not null references public.quiver_captures,
  adapter_version text not null,
  parser_version text not null,
  status text not null check(status in ('ok','refused','shell')),
  document jsonb not null,
  previous_capture_id uuid references public.quiver_captures,
  changed boolean not null,
  recorded_by uuid not null references auth.users,
  observed_at timestamptz not null,
  recorded_at timestamptz not null default clock_timestamp(),
  primary key(capture_id,adapter_version,parser_version,observed_at)
);
alter table public.quiver_capture_observations enable row level security;
revoke all on public.quiver_capture_observations from public,anon,authenticated;
grant select on public.quiver_capture_observations to authenticated;
create policy quiver_capture_observations_mage on public.quiver_capture_observations
 for select to authenticated using(public.quiver_has_role('data_mage'));

create function public.quiver_pending_captures(p_limit integer default 100,p_adapter text default 'quiver-capture-adapter-1')
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,public as $$
begin
 if auth.uid() is null or not public.quiver_has_role('data_mage') then raise exception 'Data Mage access required'; end if;
 if p_limit is null or p_limit<1 or p_limit>500 or p_adapter<>'quiver-capture-adapter-1' then raise exception 'Invalid batch'; end if;
 return (select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) from (
 select c.* from public.quiver_captures c where c.kind in ('results','scorecard')
 and not exists(select 1 from public.quiver_capture_observations o
 where o.capture_id=c.capture_id and o.adapter_version=p_adapter
 and o.observed_at=c.last_fetched_at and o.parser_version=case c.kind when 'results' then 'quiver-results-3' else 'quiver-scorecard-5' end)
 order by c.last_fetched_at,c.capture_id limit p_limit) x);
end $$;

create function public.quiver_record_capture_parse(p_capture uuid,p_document jsonb,p_observed timestamptz)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public,quiver as $$
declare c public.quiver_captures; prior record; version text; adapter text; status text; changed boolean; event_id uuid;
begin
 if auth.uid() is null or not public.quiver_has_role('data_mage') then raise exception 'Data Mage access required'; end if;
 select * into strict c from public.quiver_captures where capture_id=p_capture for share;
 if p_observed is distinct from c.last_fetched_at then raise exception 'Capture was fetched again; retry latest observation';end if;
 if c.kind not in ('results','scorecard') then raise exception 'Unsupported capture'; end if;
 version:=p_document->>'parser_version'; adapter:=p_document->>'adapter_version'; status:=p_document->>'status';
 if adapter is distinct from 'quiver-capture-adapter-1' or version is distinct from
   (case c.kind when 'results' then 'quiver-results-3' else 'quiver-scorecard-5' end)
   or status is null or status not in ('ok','refused','shell') or jsonb_typeof(p_document->'parsed') is distinct from 'object'
   or pg_column_size(p_document)>4000000 then raise exception 'Invalid parser document'; end if;
 -- Serialise by exact source URL and parser revision, including concurrent replays.
 perform pg_advisory_xact_lock(hashtextextended(c.url||adapter||version,0));
 if exists(select 1 from public.quiver_capture_observations o where o.capture_id=p_capture and o.adapter_version=adapter and o.parser_version=version and o.observed_at=p_observed)
 then
 if exists(select 1 from public.quiver_capture_observations o where o.capture_id=p_capture and o.adapter_version=adapter and o.parser_version=version and o.observed_at=p_observed and o.document is distinct from p_document) then raise exception 'Parser replay differs; release a new parser version';end if;
 return jsonb_build_object('replayed',true); end if;
 select o.capture_id,o.document,o.status into prior from public.quiver_capture_observations o
 join public.quiver_captures pc using(capture_id)
 where pc.url=c.url and o.adapter_version=adapter and o.parser_version=version
 and o.observed_at<p_observed
 order by o.observed_at desc,o.capture_id desc limit 1;
 changed:= prior.capture_id is not null and (prior.document->'parsed') is distinct from (p_document->'parsed');
 insert into public.quiver_capture_observations(capture_id,adapter_version,parser_version,status,document,previous_capture_id,changed,recorded_by,observed_at)
 values(p_capture,adapter,version,status,p_document,prior.capture_id,changed,auth.uid(),p_observed);
 insert into quiver.capture_parses(capture_id,parser_version,status,layout_signatures,summary)
 values(p_capture,version,status,
  case when c.kind='results' then array(select t->>'signature' from jsonb_array_elements(coalesce(p_document->'parsed'->'tables','[]')) t) else null end,
  jsonb_build_object('adapter_version',adapter,'changed',changed,'private_observation',true))
 on conflict(capture_id,parser_version) do nothing;
 select e.event_id into event_id from quiver.events e
 where lower(e.source_event_id)=lower(c.source_event_id)
 or lower(e.source_event_id)='0'||lower(c.source_event_id)
 order by e.event_id limit 1;
 -- Changed/refused pages are review evidence, never permission to silently rewrite sporting history.
 if changed or status<>'ok' then
 insert into quiver.review_items(kind,event_id,detail)
 values(case when status<>'ok' then 'capture_'||status else 'capture_correction' end,event_id,
 jsonb_build_object('capture_id',p_capture,'previous_capture_id',prior.capture_id,'parser_version',version,
 'adapter_version',adapter,'status',status,'requires_review',true));
 end if;
 return jsonb_build_object('replayed',false,'status',status,'changed',changed);
end $$;
revoke all on function public.quiver_pending_captures(integer,text),public.quiver_record_capture_parse(uuid,jsonb,timestamptz) from public,anon;
grant execute on function public.quiver_pending_captures(integer,text),public.quiver_record_capture_parse(uuid,jsonb,timestamptz) to authenticated;

create function public.quiver_note_capture_fetch(p_capture uuid) returns boolean
language plpgsql security definer set search_path=pg_catalog,public as $$
begin
 if auth.uid() is null or not public.quiver_has_role('data_mage') then raise exception 'Data Mage access required';end if;
 update public.quiver_captures set last_fetched_at=clock_timestamp() where capture_id=p_capture;
 if not found then raise exception 'Unknown capture';end if;
 return true;
end $$;
revoke all on function public.quiver_note_capture_fetch(uuid) from public,anon;
grant execute on function public.quiver_note_capture_fetch(uuid) to authenticated;
