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

Review and apply both SQL migrations in order. They create only `public.quiver_*` tables and policies. The second migration gives allowlisted organisers read, insert, update and delete access through the app. It does not change the existing `swfa.*` schema or let the app edit its organiser allowlist. For first access:

1. Create or invite the organiser account in Supabase Auth.
2. Find the account UUID in the Supabase dashboard or SQL editor.
3. Insert the UUID into `public.quiver_admins`.
4. Configure the anon/publishable key and project URL in Vercel.

Example allowlist insert, replacing the placeholder with the verified Auth UUID:

```sql
insert into public.quiver_admins (user_id)
values ('00000000-0000-0000-0000-000000000000');
```

Only allowlisted authenticated users can read and write Quiver tables. Browser code never receives the service-role key. After signing in, use **Database** to inspect any table, add a row, edit a row, or delete a row. Deletes are permanent; removing a scorecard also removes its ends because of the foreign-key cascade.

## Import

Use a temporary local shell with `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` set. Then run:

```sh
node scripts/import_snapshot.mjs
```

The importer posts to the new prefixed tables in batches of 250 and uses upserts. It does not issue `DELETE`, `TRUNCATE`, or update any existing SWFA tables. If a request fails, correct the underlying issue and rerun; completed batches can be safely upserted again.

## Vercel

This is a plain static site with a small Node function at `/api/config`. Import the repository into Vercel with the repository root as the project root. Set `SUPABASE_URL` and `SUPABASE_ANON_KEY` in the Vercel project settings. No build command is required. Test a private preview first, then configure Deployment Protection before attaching any public domain. The workbook dataset is not bundled into the Git source or static assets.

## QA checks

- Sign in with the allowlisted organiser account.
- Confirm the snapshot date reads 22 Nov 2026.
- Check that every member number has six digits and member names display first name then last name.
- Confirm zero-score rows are shown as registered no-shows and positive results as attended.
- Open several scorecards with multiple rounds and confirm the end table retains the original M and X marks and source link.
- Compare member counts, 2026 coverage, and scorecard rows with the source workbook.
- Check milestone rows remain marked provisional where the workbook says provisional.
- Ensure unauthenticated users cannot query the Supabase tables and that Vercel protection is on before sharing the URL.
- Test a database edit and reload the page to confirm the change persisted. Verify that a non-allowlisted account and unauthenticated request are denied.
- Workbook-derived summaries are stored in the database. Editing source results or ends does not automatically recalculate every summary; rebuild and reimport the snapshot when those base records change.
