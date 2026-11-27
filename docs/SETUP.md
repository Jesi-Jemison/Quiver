# Quiver setup and handover

This repo contains application code, an additive Supabase migration, and local import utilities. It does not contain member names, results, scorecards, or the generated member-number register.

## Prepare a private snapshot

Install Python 3 and `openpyxl` in a local environment. Keep the workbook outside this repository, then run:

```sh
python scripts/prepare_snapshot.py /path/to/QUIVER_Formula_Dashboard.xlsx
```

The script writes `.private-data/quiver-snapshot.json.gz` and `.private-data/member-number-register.csv`. `.private-data/` is ignored by Git. Member numbers are deterministic six-digit dashboard IDs based on normalized member names; they are not official membership numbers.

The export also records the source workbook checksum, the capture date, all workbook URLs, scorecard ends and data-quality rows. Scorecard-to-result links use an exact scorecard URL first, then the member/event match. The export summary reports which method was used.

## Database and access

Apply all three SQL migrations in order. They create only `public.quiver_*` tables and policies and do not change the existing `swfa.*` schema. The third migration allows anyone to read the public dashboard tables. Writes stay limited to allowlisted organisers.

To add your email as an organiser, first sign up and confirm that email in Quiver. Then run this in the Supabase SQL Editor, replacing the example address:

```sql
insert into public.quiver_admins (user_id)
select id from auth.users
where lower(email) = lower('your-email@example.com')
  and email_confirmed_at is not null
on conflict (user_id) do nothing;
```

Anyone can browse events, member results, scorecards, and the rest of the published dashboard. Signup is optional. A signed-in user can request a link to one Archer record; an organiser approves the request. Only allowlisted organisers see **Database** and can add, edit, or delete club records. Browser code never receives the service-role key. Deletes are permanent; removing a scorecard also removes its ends because of the foreign-key cascade.

In Supabase, enable email signups under **Authentication → Sign In / Providers → Email** if signups are disabled. Email confirmation is recommended. New accounts remain ordinary users until an organiser approves an Archer link or adds the verified email to `quiver_admins`.

Public tables expose member names, event results, scorecard arrows, and linked source URLs. Organiser-only source review notes and data-quality records remain private.

## Import

Use a temporary local shell with `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` set. Then run:

```sh
node scripts/import_snapshot.mjs
```

The importer posts to the new prefixed tables in batches of 250 and uses upserts. It does not issue `DELETE`, `TRUNCATE`, or update any existing SWFA tables. If a request fails, correct the underlying issue and rerun; completed batches can be safely upserted again.

## Vercel

This is a plain static site with a small Node function at `/api/config`. Import the Quiver repository into Vercel with the repository root as the project root. Set `SUPABASE_URL` and `SUPABASE_ANON_KEY` in the Vercel project settings. No build command is required. Vercel Deployment Protection must allow visitors through for the site to be publicly viewable. The workbook dataset is stored in Supabase and is not bundled into Git or static assets.

## QA checks

- Sign in with the allowlisted organiser account.
- Confirm the snapshot date reads 22 Nov 2026.
- Check that every member number has six digits and member names display first name then last name.
- Confirm zero-score rows are shown as registered no-shows and positive results as attended.
- Open several scorecards with multiple rounds and confirm the end table retains the original M and X marks and source link.
- Compare member counts, 2026 coverage, and scorecard rows with the source workbook.
- Check milestone rows remain marked provisional where the workbook says provisional.
- Confirm unauthenticated users can read the dashboard tables and cannot write them.
- Confirm a signed-up user can request only one Archer link and cannot change club records.
- Test a database edit and reload the page to confirm the change persisted. Verify that public reads work while an unauthenticated request and a normal signed-in account are denied all writes.
- Workbook-derived summaries are stored in the database. Editing source results or ends does not automatically recalculate every summary; rebuild and reimport the snapshot when those base records change.
