# Quiver

## 6 December review and release checkpoint

Start with the [consolidated recommendations and six-phase plan](docs/RECOMMENDATIONS_IMPLEMENTATION_PLAN_20261206.md). Canonical reports: [UI/mobile](docs/DESIGN_UI_MOBILE_REVIEW_20261206.md), [infrastructure/performance](docs/INFRASTRUCTURE_PERFORMANCE_REVIEW_20261206.md), [calculation diagnosis/runbook](docs/CALCULATION_QUEUE_REVIEW_20261206.md), and [preserved data/privacy review](docs/DATA_PRIVACY_REVIEW_20261206.md).

[PR #61](https://github.com/Jesi-Jemison/Quiver/pull/61) contains the focused repair and reports. Backend migration `20261206041206_quiver_bounded_attendance` is applied; its gates/catalog are verified. No new attendance run/publication or legacy supersession occurred. Frontend changes are unmerged and not deployed. Current legacy queue is 8,602 notifications; zero legacy derived versions. #54 privacy enforcement and complete calculation-family replacement remain open. This checkpoint supersedes conflicting older completion/visibility/count claims below.

Quiver is the production SWFA club dashboard at https://swfa.jesicat.online, deployed from main. Imported result coverage is through **29 November 2026**. The live archive shows all 13 years, 2014–2026, with 376 recorded events. See [current status and outstanding work](docs/CURRENT_STATUS_20261204.md). Members, Organisers and Data Mages have distinct access policies; the Organiser role still needs provisioning and signed-in acceptance. Consequential data administration remains Data Mage-only.

The [SWFA outdoor rounds list](docs/SWFA_OUTDOOR_ROUNDS.md) and [machine-readable 2022 club reference](reference/swfa-outdoor-rounds-2022.json) define the 38 named outdoor target variants supplied by The Ridge. Captured event and scorecard stages remain the source of truth for actual shooting. The older `reference/target-rounds-supplied.html` is comparison evidence for other variants.

Start with the [current roadmap](docs/DATA_INTELLIGENCE_ROADMAP.md) and [full implementation plan](docs/QUIVER_FULL_IMPLEMENTATION_PLAN.md). Historical implementation notes do not prove that each workflow works end to end. The latest event is imported; automatic source publication and complete milestone/ranking calculations remain open work.

The first build includes:

- Club overview: active and inactive member counts, lifetime attended shoots, weighted arrow accuracy, yearly growth, common divisions, and score distribution.
- Member directory and profiles: generated six-digit member numbers, first and last attendance, class/division/gender/round filters, event history, trends, and milestone evidence.
- Event history and detail: registered members, attended results, zero-score no-shows, grouping by division/class/gender/round, and preserved source links.
- Scorecard browser: one member/event card with rounds and end rows; six arrow columns preserve `M` and `X` marks.
- Milestone catalogue and evidence, plus year-by-year source coverage and review queue.
- Public event and scorecard browsing without a sign-in.
- Optional account signup with a reviewed request to link a member record as “My Archer”.
- Data Mage database workspace with reviewed changes and dependency checks. Organisers cannot edit Database.

## Data and privacy

The workbook and generated member exports are deliberately excluded from Git. The stable six-digit numbers are generated dashboard identifiers, **not official SWFA membership numbers**. The site reads public dashboard tables from `public.quiver_*`; role-checked administrative workflows control changes to club records. Signup is optional, and Archer profile links require organiser approval. Existing `swfa.*` records are left untouched by the migrations and import scripts.

The workbook is a snapshot, not a live feed. Public tables include member names, event results, scorecard arrows, and linked source URLs. Organiser-only source review notes and data-quality details stay private. Profiles and aggregates remain provisional until the club has checked source matching and milestone rules.

## Local preview

Use Python with `openpyxl` available, then run:

```sh
python scripts/prepare_snapshot.py /path/to/QUIVER_Formula_Dashboard.xlsx
node dev-server.mjs
```

Open `http://127.0.0.1:4173`. The local preview serves the ignored `.private-data/` file from a loopback-only development server. It is not exposed by the Vercel build.

## Supabase setup

1. Review and apply migrations `202611260001_quiver_workbook_snapshot.sql`, `202611260002_quiver_admin_writes.sql`, and `202611270001_quiver_public_viewer_and_archer_claims.sql` in order. They only affect prefixed tables.
2. Create and confirm the organiser’s Quiver account. In Supabase SQL Editor, insert its user ID into `public.quiver_admins` by email. See [`docs/SETUP.md`](docs/SETUP.md) for the exact query.
3. Generate the private snapshot with the command above.
4. In a local shell, set `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`, then run `node scripts/import_snapshot.mjs`. The service-role key is needed only for the import; never place it in Vercel or browser code. Upserts are keyed and restartable.
5. Set `SUPABASE_URL` and `SUPABASE_ANON_KEY` as Vercel environment variables. These are read by `api/config.js`; the anon key is public and the database RLS policies control access.
6. Anyone can read the public dashboard. Signed-up users can request a link under **My Archer**; an organiser reviews requests in `quiver_user_archers` from the **Database** view. Only allowlisted organisers can change club records. Deletes are permanent. Editing source result or end rows does not recalculate workbook-derived summary tables automatically.

Keep the generated six-digit numbers and workbook data in `.private-data/`. Never commit that directory or copy it into a public folder.

## Definitions

- Attended: the member has a score greater than zero.
- Registered no-show: the member has a result row with score zero.
- No result row: no registration is recorded in this snapshot.
- Arrow notation: `M` is zero points; `X` is ten points with its special mark retained. Blank or unverified values are not treated as misses.
- Active member: a positive score within the 12 months ending on the snapshot date.
- Overall accuracy: verified arrow points divided by ten times verified arrows, weighted across member records.

See [`docs/SETUP.md`](docs/SETUP.md) for the detailed handover steps and [`docs/DATA_MODEL.md`](docs/DATA_MODEL.md) for table and source-link structure.
