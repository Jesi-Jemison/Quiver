-- "Refresh now": Organisers and Data Mages queue a request; the automation account picks it up
-- (about every 10 minutes), runs the importer and records counts only. No names are stored.
create table if not exists public.quiver_refresh_requests (
  request_id uuid primary key default gen_random_uuid(),
  requested_by uuid not null,
  requested_at timestamptz not null default now(),
  status text not null default 'pending' check (status in ('pending','running','done','failed')),
  started_at timestamptz, finished_at timestamptz, summary jsonb
);
alter table public.quiver_refresh_requests enable row level security;
revoke all on public.quiver_refresh_requests from public, anon, authenticated;

create or replace function public.quiver_request_source_refresh() returns jsonb
language plpgsql security definer set search_path = pg_catalog, public, auth as $$
declare existing public.quiver_refresh_requests; created public.quiver_refresh_requests;
begin
  if auth.uid() is null or not public.quiver_has_role('organizer') then
    raise exception 'Organiser or Data Mage access required' using errcode = '42501';
  end if;
  select * into existing from public.quiver_refresh_requests where status in ('pending','running') order by requested_at limit 1;
  if found then return jsonb_build_object('request_id', existing.request_id, 'status', existing.status, 'already_queued', true); end if;
  select * into existing from public.quiver_refresh_requests where requested_at > now() - interval '5 minutes' order by requested_at desc limit 1;
  if found then raise exception 'A refresh finished less than 5 minutes ago' using errcode = '55000'; end if;
  insert into public.quiver_refresh_requests(requested_by) values (auth.uid()) returning * into created;
  insert into public.quiver_admin_audit(actor_user_id, action, before_value, after_value)
    values (auth.uid(), 'source_refresh_requested', null, jsonb_build_object('request_id', created.request_id));
  return jsonb_build_object('request_id', created.request_id, 'status', created.status, 'already_queued', false);
end $$;

create or replace function public.quiver_source_refresh_status() returns jsonb
language plpgsql stable security definer set search_path = pg_catalog, public, auth as $$
begin
  if auth.uid() is null or not public.quiver_has_role('organizer') then
    raise exception 'Organiser or Data Mage access required' using errcode = '42501';
  end if;
  return coalesce((select jsonb_agg(to_jsonb(x) order by x.requested_at desc) from (
    select request_id, requested_at, status, started_at, finished_at, summary
    from public.quiver_refresh_requests order by requested_at desc limit 5) x), '[]'::jsonb);
end $$;

create or replace function public.quiver_claim_source_refresh() returns uuid
language plpgsql security definer set search_path = pg_catalog, public, auth as $$
declare picked uuid;
begin
  if auth.uid() is null or not public.quiver_has_role('data_mage') then
    raise exception 'Data Mage access required' using errcode = '42501';
  end if;
  update public.quiver_refresh_requests set status = 'failed', finished_at = now(), summary = jsonb_build_object('error', 'timed out while running')
    where status = 'running' and started_at < now() - interval '30 minutes';
  update public.quiver_refresh_requests set status = 'running', started_at = now()
    where request_id = (select request_id from public.quiver_refresh_requests where status = 'pending' order by requested_at limit 1 for update skip locked)
    returning request_id into picked;
  return picked;
end $$;

create or replace function public.quiver_finish_source_refresh(p_request uuid, p_ok boolean, p_summary jsonb) returns void
language plpgsql security definer set search_path = pg_catalog, public, auth as $$
begin
  if auth.uid() is null or not public.quiver_has_role('data_mage') then
    raise exception 'Data Mage access required' using errcode = '42501';
  end if;
  update public.quiver_refresh_requests set status = case when p_ok then 'done' else 'failed' end, finished_at = now(),
    summary = coalesce(p_summary, '{}'::jsonb) where request_id = p_request and status = 'running';
end $$;

revoke all on function public.quiver_request_source_refresh(), public.quiver_source_refresh_status(), public.quiver_claim_source_refresh(),
  public.quiver_finish_source_refresh(uuid, boolean, jsonb) from public, anon;
grant execute on function public.quiver_request_source_refresh(), public.quiver_source_refresh_status(), public.quiver_claim_source_refresh(),
  public.quiver_finish_source_refresh(uuid, boolean, jsonb) to authenticated;
