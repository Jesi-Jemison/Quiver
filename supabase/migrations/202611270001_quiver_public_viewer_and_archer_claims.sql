-- Public read-only access to the new Quiver snapshot tables.
-- Writes remain limited to authenticated accounts listed in quiver_admins.
-- Existing public.swfa tables are not changed.

do $$
declare
  t text;
begin
  foreach t in array array[
    'quiver_snapshot_meta', 'quiver_members', 'quiver_events',
    'quiver_results', 'quiver_scorecards', 'quiver_ends', 'quiver_milestones',
    'quiver_milestone_catalogue', 'quiver_coverage', 'quiver_growth_monthly',
    'quiver_growth_yearly'
  ] loop
    execute format('grant select on table public.%I to anon, authenticated', t);
    execute format('drop policy if exists %I on public.%I', t || '_public_read', t);
    execute format('create policy %I on public.%I for select to anon, authenticated using (true)', t || '_public_read', t);
  end loop;
end $$;

create table if not exists public.quiver_user_archers (
  user_id uuid primary key references auth.users(id) on delete cascade,
  member_number char(6) unique references public.quiver_members(member_number),
  claim_status text not null default 'pending' check (claim_status in ('pending','approved','rejected')),
  requested_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users(id),
  review_note text
);

alter table public.quiver_user_archers enable row level security;
revoke all on table public.quiver_user_archers from anon, authenticated;
grant select, insert, update, delete on table public.quiver_user_archers to authenticated;

drop policy if exists quiver_user_archers_owner_read on public.quiver_user_archers;
create policy quiver_user_archers_owner_read on public.quiver_user_archers
  for select to authenticated
  using (user_id = auth.uid() or public.quiver_is_admin());

drop policy if exists quiver_user_archers_owner_request on public.quiver_user_archers;
create policy quiver_user_archers_owner_request on public.quiver_user_archers
  for insert to authenticated
  with check (user_id = auth.uid() and claim_status = 'pending');

drop policy if exists quiver_user_archers_admin_manage on public.quiver_user_archers;
create policy quiver_user_archers_admin_manage on public.quiver_user_archers
  for all to authenticated
  using (public.quiver_is_admin())
  with check (public.quiver_is_admin());
