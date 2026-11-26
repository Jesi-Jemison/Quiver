-- Allow explicitly allowlisted Quiver organisers to maintain the separate
-- public.quiver_* snapshot tables through the authenticated dashboard.
-- Existing public.swfa records and access policies are not changed.

do $$
declare
  t text;
begin
  foreach t in array array[
    'quiver_snapshot_meta', 'quiver_members', 'quiver_events',
    'quiver_results', 'quiver_scorecards', 'quiver_ends', 'quiver_milestones',
    'quiver_milestone_catalogue', 'quiver_coverage', 'quiver_growth_monthly',
    'quiver_growth_yearly', 'quiver_source_urls', 'quiver_data_quality'
  ] loop
    execute format('grant select, insert, update, delete on table public.%I to authenticated', t);
    execute format('drop policy if exists %I on public.%I', t || '_admin_write', t);
    execute format(
      'create policy %I on public.%I for all to authenticated using (public.quiver_is_admin()) with check (public.quiver_is_admin())',
      t || '_admin_write', t
    );
  end loop;
end $$;

-- Keep the allowlist itself controlled through the Supabase SQL editor.
revoke insert, update, delete on table public.quiver_admins from authenticated;
