-- Additive snapshot tables for the new Quiver dashboard.
-- This migration does not update or delete any existing SWFA/Quiver rows.

create table if not exists public.quiver_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create or replace function public.quiver_is_admin()
returns boolean
language sql
stable
security definer
set search_path = public, auth
as $$
  select exists (
    select 1 from public.quiver_admins a where a.user_id = auth.uid()
  );
$$;

revoke all on function public.quiver_is_admin() from public, anon;
grant execute on function public.quiver_is_admin() to authenticated;

create table if not exists public.quiver_snapshot_meta (
  meta_key text primary key,
  meta_value jsonb not null
);

create table if not exists public.quiver_members (
  member_number char(6) primary key check (member_number ~ '^[0-9]{6}$'),
  name text not null,
  original_name text,
  activity_status text,
  lifetime_attended_events integer not null default 0,
  registered_no_shows integer not null default 0,
  first_attended date,
  last_attended date,
  last_division text,
  last_class text,
  last_gender text,
  last_round text,
  verified_arrows integer not null default 0,
  average_arrow_score numeric,
  overall_accuracy numeric,
  accuracy_percent numeric,
  verified_x integer not null default 0,
  most_common_division text,
  average_raw_event_total numeric,
  score_distribution jsonb not null default '{}'::jsonb,
  source_kind text not null default 'workbook member summary'
);

create table if not exists public.quiver_events (
  event_key text primary key,
  event_date date,
  event_name text not null,
  event_id text,
  results_url text,
  registered_count integer not null default 0,
  attended_count integer not null default 0,
  no_show_count integer not null default 0,
  divisions jsonb not null default '{}'::jsonb,
  rounds jsonb not null default '{}'::jsonb
);

create table if not exists public.quiver_results (
  result_id text primary key,
  member_number char(6) references public.quiver_members(member_number),
  member_name text not null,
  event_key text references public.quiver_events(event_key),
  event_date date,
  event_name text not null,
  event_id text,
  status text not null,
  score numeric,
  division text,
  class_name text,
  gender text,
  round_name text,
  verified_arrows integer not null default 0,
  verified_arrow_points numeric not null default 0,
  verified_ends integer not null default 0,
  ends_needing_review integer not null default 0,
  scorecard_url text,
  results_url text,
  year text
);

create table if not exists public.quiver_scorecards (
  card_id text primary key,
  member_number char(6) references public.quiver_members(member_number),
  member_name text not null,
  event_key text references public.quiver_events(event_key),
  event_date date,
  event_name text not null,
  event_id text,
  original_recorded_name text,
  reported_end_count integer not null default 0,
  scorecard_url text,
  scorecard_urls text[] not null default '{}',
  expanded_end_count integer not null default 0,
  verified_end_count integer not null default 0,
  ends_needing_review integer not null default 0,
  link_method text not null
);

create table if not exists public.quiver_ends (
  end_id text primary key,
  card_id text not null references public.quiver_scorecards(card_id) on delete cascade,
  member_number char(6) references public.quiver_members(member_number),
  round_name text not null,
  distance text,
  target text,
  end_number integer,
  arrow_1 text,
  arrow_2 text,
  arrow_3 text,
  arrow_4 text,
  arrow_5 text,
  arrow_6 text,
  end_score numeric,
  cumulative_score numeric,
  average numeric,
  verification text,
  line_number integer
);

create table if not exists public.quiver_milestones (
  evidence_id text primary key,
  member_number char(6) references public.quiver_members(member_number),
  member_name text not null,
  milestone_id text,
  milestone_name text,
  occurrence_date date,
  evidence text,
  status text not null default 'Provisional'
);

create table if not exists public.quiver_milestone_catalogue (
  milestone_id text primary key,
  category text,
  milestone_name text,
  award_type text,
  frequency text,
  unlock_rule text,
  threshold numeric,
  measure text,
  badge_family text,
  required_data text,
  comparison_scope text,
  evaluation text,
  notes text
);

create table if not exists public.quiver_coverage (
  year text primary key,
  captured_event_records integer,
  events_with_results integer,
  result_rows integer,
  positive_result_rows integer,
  linked_scorecard_urls integer,
  verified_scorecards integer,
  verified_ends integer
);

create table if not exists public.quiver_growth_monthly (
  month text primary key,
  new_members integer,
  cumulative_members integer
);

create table if not exists public.quiver_growth_yearly (
  year text primary key,
  new_members integer,
  cumulative_members integer
);

create table if not exists public.quiver_source_urls (
  source_id text primary key,
  event_date date,
  event_name text,
  event_id text,
  source_type text,
  source_url text,
  final_url text,
  capture_status text,
  http_status text,
  sha256 text,
  archive_path text,
  related_urls jsonb not null default '[]'::jsonb
);

create table if not exists public.quiver_data_quality (
  issue_id text primary key,
  issue text not null,
  event_date date,
  member_number char(6) references public.quiver_members(member_number),
  member_name text,
  event_id text,
  scorecard_url text,
  review text
);

create index if not exists quiver_results_member_date_idx on public.quiver_results (member_number, event_date desc);
create index if not exists quiver_results_event_idx on public.quiver_results (event_key);
create index if not exists quiver_results_filters_idx on public.quiver_results (division, class_name, gender, round_name);
create index if not exists quiver_scorecards_member_date_idx on public.quiver_scorecards (member_number, event_date desc);
create index if not exists quiver_ends_card_round_idx on public.quiver_ends (card_id, round_name, end_number);
create index if not exists quiver_milestones_member_idx on public.quiver_milestones (member_number, occurrence_date desc);

do $$
declare
  t text;
begin
  foreach t in array array[
    'quiver_admins', 'quiver_snapshot_meta', 'quiver_members', 'quiver_events',
    'quiver_results', 'quiver_scorecards', 'quiver_ends', 'quiver_milestones',
    'quiver_milestone_catalogue', 'quiver_coverage', 'quiver_growth_monthly',
    'quiver_growth_yearly', 'quiver_source_urls', 'quiver_data_quality'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon, authenticated', t);
    execute format('grant all on table public.%I to service_role', t);
  end loop;
end $$;

create policy quiver_admins_select_self on public.quiver_admins
  for select to authenticated using (user_id = auth.uid());

do $$
declare
  t text;
begin
  foreach t in array array[
    'quiver_snapshot_meta', 'quiver_members', 'quiver_events', 'quiver_results',
    'quiver_scorecards', 'quiver_ends', 'quiver_milestones', 'quiver_milestone_catalogue',
    'quiver_coverage', 'quiver_growth_monthly', 'quiver_growth_yearly',
    'quiver_source_urls', 'quiver_data_quality'
  ] loop
    execute format('grant select on table public.%I to authenticated', t);
    execute format('create policy %I on public.%I for select to authenticated using (public.quiver_is_admin())', t || '_admin_read', t);
  end loop;
end $$;
