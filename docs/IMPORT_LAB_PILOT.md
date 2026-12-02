# Import and club lab pilot

> Current status: the [3 December roadmap](DATA_INTELLIGENCE_ROADMAP.md) and [full implementation plan](QUIVER_FULL_IMPLEMENTATION_PLAN.md) supersede historical rollout/completion claims below. Source updater and scoring code are merged into production; usable matching, source projections, historical enrichment and published calculation workflows still have open work.

This branch implements an additive private pilot, not the entire implementation prompt. It preserves the current dashboard and existing Data Mage write authority. No migration, import, schedule, production deployment or external claim was activated during this work.

## Verified baseline

- Production: `https://swfa.jesicat.online`, Vercel project `swfa-quiver`, repository `Jesi-Jemison/Quiver`, branch `main`, commit `29b55a8601795f53bd6b7315ff45243839eeea1d` when inspected on 30 November 2026.
- Supabase project: `Quiver`, ref `rvflotbyhkxymmvyhpgo`. Only its default branch was available. No separate hosted test database was configured or provisioned.
- Roles remain `member`, `organizer`, `data_mage`, with suspended accounts excluded by the existing role function. New lab navigation requires staff; every private RPC repeats the database role check. Existing Database and Data intelligence remain Data Mage-only.
- Existing sections retained: Home, Members, Events, Calendar, Milestones, Data coverage, Archer Profile, Data Mage, Database and Data intelligence. Existing public read policies were not narrowed.
- Database reads found 4,957 results, 4,942 cards and 74,598 ends. These are stored row counts, not proof of source completeness. The existing import is a workbook snapshot, not an automatic live feed.
- Recorded event counts by year: 2014 17; 2015 35; 2016 30; 2017 25; 2018 25; 2019 34; 2020 26; 2021 16; 2022 13; 2023 32; 2024 37; 2025 43; 2026 45. These include stored future events and cannot be substituted for a fresh calendar-discovery audit.
- `scripts/prepare_snapshot.py` creates the private workbook projection. `scripts/import_snapshot.mjs` upserts tables separately; it is not an atomic source-event importer. `scripts/recalculate.mjs` uses the existing reviewed recalculation path.
- The legacy repository has `workers/ingestion/import.mjs`, `historical-backfill.mjs`, `captured-annual-import.mjs` and source archive workflows. Those use `swfa.*` and separate observation/import contracts. They are read-only references here; no legacy files or data were modified.
- Legacy routine workflow run `46240812625` was failed when inspected. The failure cause was not verified. Earlier context reports exhausted Actions minutes; no additional Actions jobs were dispatched.

## Architecture

Current production:

```mermaid
flowchart TD
  W["Private workbook"] --> P["Snapshot preparation"]
  P --> I["Table upserts"]
  I --> D["public.quiver tables"]
  D --> U["Existing dashboard"]
  D --> R["Reviewed recalculation"]
  R --> U
```

New private pilot:

```mermaid
flowchart TD
  S["Staff refresh request"] --> Q["Durable queue and lease"]
  Q --> C["Test worker: public HTTP"]
  C --> A["Private snapshots and CSV"]
  C --> O["Append-only observations"]
  O --> V["Review and mapping validation"]
  V --> G["Future approved publication adapter"]
```

The last adapter is deliberately not implemented or activated. Captured HTML is never guessed into production result/arrow rows. Empty or unsupported pages are review cases, not evidence of zero results.

## Implemented pilot

| Area | Behaviour | Boundary |
| --- | --- | --- |
| Private navigation | Six lab sections through Club lab; Organiser and Data Mage | Hosted use needs the new migration |
| Performance | Trailing 12 calendar months to the labelled snapshot cutoff, simultaneous filters, two nested group selectors, comparison keys and eligible sample counts | Unknown stage/category fields remain unknown; rating requires explicit verified coverage |
| Attendance | First confirmed complete non-zero card; distinct reviewed league events; fifth-shoot preview | Existing profile first-seen fields are preserved; no paid-membership claim; no approved season policy seeded |
| Event review | League, non-league and unreviewed flags; immutable versions, expected-version protection and audit | Flags alone do not approve league eligibility |
| Awards | Imported rating, source %GMB, category and classification; positive-rating display hypothesis | No automatic classification, qualifying-round engine or external claims |
| Handicap | Evidence-required allowance preview and pre-event cutoff helper | Official calculator parity and Last 5 mode remain unverified |
| Club points | Deterministic preview API with explicit points, comparison cohorts, ties and improvement history | No invented points or activation; UI currently saves policy drafts rather than publishing standings |
| Rules | Scoped mapping precedence, overlap conflicts and immutable private policy drafts | Existing Data Mage scoring workflow retains activation authority |
| Imports | Staff request IDs, active-scope coalescing, global worker lease, three recovery attempts, private run status | No worker or schedule installed; pilot worker refuses the production database |
| Source exports | URL capture, link discovery, UTF-8 CSV-only/replay/validate modes, checksum/version/provenance | Unmapped page and section exports; normalized grains need reviewed adapters |
| Round evidence | Complete supplied Target Rounds table and reader preserving same-distance face blocks | Reference sequence is not promoted into observed shoot order |

## Data dictionary and source mapping

| Object or field | Grain / meaning | Source and treatment |
| --- | --- | --- |
| `quiver_lab_event_reviews` | One immutable review version per event | Staff evidence, reason, actor, prior version; current head has no successor |
| `quiver_lab_policy_drafts` | One immutable preview policy | Explicit JSON, source, reason; status cannot become active |
| `quiver_lab_audit` | One mutation/request observation | Actor, time, before/after, reason and rules version |
| `quiver_ingest_runs` | One scoped request/run | Scope hash, queued/running/partial/failed/successful, attempts, lease, counts/errors |
| `quiver_ingest_observations` | Source key + grain + content hash | Append-only versions; parent key, URL, parser, collection time and completeness |
| Snapshot `body` | Exact captured HTML page | Private file only, SHA-256 checked before replay |
| `heading_text` | Heading preceding a captured table | Retained verbatim as text; does not auto-assign a club division |
| Source row `cells` | Original cell text at a table ordinal | Zero, X, M and blanks preserved; unsupported columns stay unmapped |
| `source_record_key` | Source URL/table/row scoped deterministic pilot key | Row ordinal is only capture identity; never use it as a member or corrected result identity without review |
| `bow_type` | Equipment category | Existing source `division` is preserved; no SWFA division inference from a round |
| `club_division` | Separate local competition group | Scoped override before observed evidence before dated fallback; ambiguity blocks resolution |
| Reference blocks | Round, arrows, face and distance | Supplied table tokens; no automatic event mapping or stage publication |
| Confirmed card | Complete verified end totals agree with stored result totals and one card per member/event | Conservative eligibility; mixed/multiple-card cases remain reviewable |

The observation schema admits separate event, section, member, registration, result, card, stage, end, arrow, award occurrence, claim and exception grains. The current capture worker populates source pages only. It does not manufacture the remaining grains.

## Windows runbook

Run commands from the repository. Outputs must remain in ignored `.private-data/` or an equivalent private directory. Source exports can contain member information.

```powershell
# Replace the example ID with a permitted original source link.
node scripts/source-pipeline.mjs discover 'https://archersdiary.com/ViewResults.aspx?id=SOURCE_ID'
node scripts/source-pipeline.mjs collect 'https://archersdiary.com/Scorecard.aspx?id=SOURCE_ID'
node scripts/source-pipeline.mjs validate '.private-data/source-pilot/HASH.json'
node scripts/source-pipeline.mjs csv-only '.private-data/source-pilot/HASH.json'
node scripts/source-pipeline.mjs replay '.private-data/source-pilot/HASH.json' '.private-data/replayed'
```

CSV output has separate page, section, source-row, exception and manifest files. Each includes schema/parser version, source URL, content hash, run ID, collection time and grain. Spreadsheet formula prefixes are escaped in CSV; original text stays in the snapshot. The optional ZIP and normalized range/year export package are not implemented.

For a hosted test pilot, review/apply the migration chain to an approved separate database, configure the preview with that database and the existing preview-write opt-in, and sign in with a test staff account. The worker requires server-only `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` and preferably `QUIVER_PRIVATE_WORKER_DIR` on a durable private volume. Never expose its credential through browser code or logs.

```powershell
node scripts/ingest-worker.mjs
```

This claims one queued job, captures permitted result/card links sequentially and finishes a private observation batch. It does not touch existing dashboard rows. Run status reports pages, failures, remaining URLs and elapsed time. A lease lasts five minutes; collection stops before its deadline. A crashed worker can be reclaimed after lease expiry, up to three attempts. An old worker's completion is rejected. Unchanged observations are idempotent by source key, grain and content hash.

For partial runs, inspect the private report and retained snapshots; replay individual captures, resolve unsupported layouts, and request a new scoped review. There is no automatic continuation of `remaining_urls` yet. Failed runs cannot publish observations. Earlier valid versions stay present.

Rollback for this additive pilot is to revert the UI/code commit and stop the test worker. Existing production schema is untouched. Preserve new review/audit tables for evidence; do not delete them as a routine rollback. Draft and event corrections append new versions. Existing Data Mage mutation rollback remains unchanged.

## Runner decision and activation gates

| Runner | Fit | Remaining verification |
| --- | --- | --- |
| GitHub Actions | Existing legacy collection infrastructure, checkpoints | Minutes/billing, failure cause, long browser runtime and schedule reliability |
| Vercel Cron | Possible short HTTP dispatch | Plan limits, authenticated dispatch and actual duration; not selected |
| Supabase job | Durable database queue and lightweight dispatch | Extension/network permissions; do not run browser scraping in SQL |
| Dedicated worker | Preferred candidate for long/browser collection | Approved host, durable storage, credentials, bounded retries and benchmark |

No real-page HTTP/browser timing comparison was completed: shell network access was unavailable and the attempted browser session lost its connection. Public Target Rounds and official documentation were readable through search, but a sampled results URL was not. Do not treat this as proof that results require browser rendering. Supported vendor structured exports remain unverified.

Confirm the club's Sunday publication window before enabling a schedule. Store the timezone as `Australia/Sydney`, not a fixed UTC offset. Configure one dispatcher to request the same durable queue used by staff. No schedule was created by this PR.

## Validation and remaining work

All 65 Node tests passed after recovery, including staff-access, worker, bounded-backoff and weighted-denominator checks. JavaScript syntax checks passed. The full migration chain including the new pilot migration parsed/applied to an isolated PostgreSQL 18 cluster.

The new lab SQL regression passed against an ordinary disposable PostgreSQL server with synthetic fixtures and rollback. It verifies staff-only RPC reads/writes, member rejection, direct-table denial for both roles, immutable event review, stale-version rejection, preview-only drafts, coalesced requests, one durable lease, invalid/superseded completion rejection and same-source replay. New private tables expose no client SELECT grants; their role-checked RPCs are the supported access path.

A historical role/RLS regression still fails in this local cluster. Its member query sees rows despite a false role predicate; this was reproduced in ordinary server mode after the initial standalone failure. That unchanged regression needs separate investigation before rollout. Do not interpret this pilot's tests as validation of all existing production policies. No production test writes were performed. Browser review remains outstanding.

Before merge/activation:

1. Complete real-role RLS and concurrent-worker tests on the approved review database; review private exports and preview-write isolation.
2. Run desktop/mobile browser journeys, including all six sections, ordinary member denial, event review conflicts and refresh status.
3. Verify vendor export support and benchmark normal/historical/partial/invalid/custom/multi-section permitted pages. Audit discovery from 2014 against stored coverage.
4. Build fixture-backed normalized adapters with stable source IDs and correction matching; preserve stages, zeros, missing/invalid data, awards and claims independently. Add atomic reviewed dashboard publication and replay/reconciliation.
5. Implement durable remaining-URL continuation and alerts; select/approve hosting and Sunday publication timing. Basic transient HTTP retries now use three bounded attempts, short backoff and short Retry-After values; longer rate limits require a later run.
6. Validate official classification/handicap fixtures and effective rule editions with the recorder. Confirm minimum history, ties, league seasons/partial cards, 50% attendance record eligibility, points and any age/bow/face coefficients before activation.
7. Add usable rule-preview forms, full imported award/claim occurrence views, normalized range/year exports and optional event ZIP. Current JSON draft forms are a pilot interface.

## Primary references

- [AA Shooting Rules v7.2, July 2026](https://archery.org.au/wp-content/uploads/2026/07/SHOOTINGRULES-AA-2026-07-01.pdf)
- [Archer's Diary Target Rounds](https://archersdiary.com/TargetRounds.aspx)
- [Classification lookup](https://archersdiary.com/ClassificationLookup.aspx)
- [Handicap import cutoff](https://support.archersdiary.com/help/iManage2/Handicaps.html)
- [GitHub workflow troubleshooting](https://docs.github.com/en/actions/how-tos/troubleshoot-workflows)

The supplied research and basics attachments are project evidence. %GMB samples are tested only as a display hypothesis; no rating formula or official classification is reverse-engineered.
