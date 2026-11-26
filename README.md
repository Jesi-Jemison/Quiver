# Quiver

Private SWFA member dashboard and scorecard viewer. This is a separate codebase for a workbook-based snapshot through **22 November 2026**. It does not replace the existing Quiver site or connect to its live tables by default.

The first build includes:

- Club overview: active and inactive member counts, lifetime attended shoots, weighted arrow accuracy, yearly growth, common divisions, and score distribution.
- Member directory and profiles: generated six-digit member numbers, first and last attendance, class/division/gender/round filters, event history, trends, and milestone evidence.
- Event history and detail: registered members, attended results, zero-score no-shows, grouping by division/class/gender/round, and preserved source links.
- Scorecard browser: one member/event card with rounds and end rows; six arrow columns preserve `M` and `X` marks.
- Milestone catalogue and evidence, plus year-by-year source coverage and review queue.
- Organiser database workspace to inspect, create, edit and delete records across the private Quiver tables.

## Data and privacy

The workbook and generated member exports are deliberately excluded from Git. The stable six-digit numbers are generated dashboard identifiers, **not official SWFA membership numbers**. The site reads and, for allowlisted organisers, writes records in a private `public.quiver_*` table set protected by Supabase Auth and row-level security. Existing `swfa.*` records are left untouched by the migrations and import scripts.

The workbook is a snapshot, not a live feed. All profiles and aggregates should be treated as provisional until the club has checked source-name matching and milestone rules. Do not deploy member data publicly. Configure Vercel Deployment Protection before connecting a public domain.

## Local preview

Use Python with `openpyxl` available, then run:

```sh
python scripts/prepare_snapshot.py /path/to/QUIVER_Formula_Dashboard.xlsx
node dev-server.mjs
```

Open `http://127.0.0.1:4173`. The local preview serves the ignored `.private-data/` file from a loopback-only development server. It is not exposed by the Vercel build.

## Supabase setup

1. Review and apply migrations `202611260001_quiver_workbook_snapshot.sql` and `202611260002_quiver_admin_writes.sql` in order. They only create/add policies for prefixed tables.
2. Create the organiser’s Supabase Auth user. Add that exact Auth user UUID to `public.quiver_admins` through the Supabase SQL editor.
3. Generate the private snapshot with the command above.
4. In a local shell, set `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`, then run `node scripts/import_snapshot.mjs`. The service-role key is needed only for the import; never place it in Vercel or browser code. Upserts are keyed and restartable.
5. Set `SUPABASE_URL` and `SUPABASE_ANON_KEY` as Vercel environment variables. These are read by `api/config.js`; the anon key is public and the database RLS policies control access.
6. After signing in as an allowlisted organiser, use the **Database** view to add, update, or remove rows in the new Quiver tables. Deletes are permanent. Editing source result or end rows does not recalculate workbook-derived summary tables automatically.

Keep the generated six-digit numbers and workbook data in `.private-data/`. Never commit that directory or copy it into a public folder.

## Definitions

- Attended: the member has a score greater than zero.
- Registered no-show: the member has a result row with score zero.
- No result row: no registration is recorded in this snapshot.
- Arrow notation: `M` is zero points; `X` is ten points with its special mark retained. Blank or unverified values are not treated as misses.
- Active member: a positive score within the 12 months ending on the snapshot date.
- Overall accuracy: verified arrow points divided by ten times verified arrows, weighted across member records.

See [`docs/SETUP.md`](docs/SETUP.md) for the detailed handover steps and [`docs/DATA_MODEL.md`](docs/DATA_MODEL.md) for table and source-link structure.
