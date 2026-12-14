# Quiver current status

## Verified PR release - 14 December 2026

- **Weekly improvement #94 merged:** `3686fc8`; 179 Node tests and [hosted CI 49198093426](https://github.com/Jesi-Jemison/Quiver/actions/runs/49198093426) passed. Duplicate result IDs, invalid source evidence, unknown rating scopes and nonfinite ratings are excluded. Production app.js returns HTTP 200 with weekly metrics and the validated result-deduplication path, retaining direct tenure labels and attendance-first totals.
- **Capture ingestion #84 merged:** `108f0af`; combined-head [CI 49198793691](https://github.com/Jesi-Jemison/Quiver/actions/runs/49198793691) passed 184 Node tests, migration/SQL regressions, four-width browser checks and importer E2E. Production migration applied in the signed-in Quiver SQL editor after the connector confirmation expired. Independent readback matched all three installed function bodies to the reviewed file; RLS is enabled, anonymous reads/worker access are denied, and Data Mage guards remain intact. Migration history records `202612130002`.
- **Normal bot ingestion verified:** [push run 49198963045](https://github.com/Jesi-Jemison/Quiver/actions/runs/49198963045) succeeded through the existing automation Data Mage account. All 52 private captures now have 52 successful observations and 52 parse records, zero non-ok observations and zero pending captures at readback. The initial pass was parse-only: no new source pages fetched and no canonical source facts or identities rewritten. Subsequent successful Source import runs connect to bounded two-shoot capture/parser ingestion.
- **Handover #90 reconciled:** the original closed schema/Fetch-now draft is brought forward as this verified release record. Schema-copy facts remain distinct from capture parsing, calculation publication and website adoption. Fetch now #89 remains dependent on its existing production dispatch-token configuration, with the polling fallback preserved; no credentials were copied or changed.
- **Attendance baseline-v2 installed:** the start/process/publish functions now use the positive-attendance baseline. No attendance publication has been created (0 at readback); the old v1 run stays unpublished and unsupported legacy notifications remain retained.

**Next executable step:** stage a fresh baseline-v2 run through Bounded attendance calculations, inspect independent per-member/event differences, obtain the current review digest, publish that reviewed version and implement authorised UI/export adoption. Historical scorecard completeness, canonical correction acceptance, actual Member/Organiser phone journeys and the remaining policy-dependent features remain separate roadmap work. Do not treat merged code or 52 parsed captures as complete historical infill.


## PR completion - 14 December 2026

- Weekly improvement [#94](https://github.com/Jesi-Jemison/Quiver/pull/94) merged as `3686fc8`. Sydney calendar weeks show arrow-weighted accuracy, percentage-point changes and same-round/bow recorded-rating changes. Missing weeks remain unknown; repeated result IDs, invalid evidence, unknown rating scopes and nonfinite values are excluded. All 179 Node tests and hosted CI [49198093426](https://github.com/Jesi-Jemison/Quiver/actions/runs/49198093426) passed. This does not establish independent official rating parity or activate annual sporting awards.
- Production baseline-v2 migration is now installed and read back; the previous v1 run remains unpublished. Fresh staging, reviewed publication and authorised summary adoption are still next steps.
- Capture migration for [#84](https://github.com/Jesi-Jemison/Quiver/pull/84) is now installed. The connector confirmation expired, so the reviewed transaction was executed in the signed-in Quiver SQL editor. Independent readback confirms observation storage, fetch timestamps, Data Mage guards, RLS and no anonymous read/worker access. History records `202612130002`. The previous migration blocker is resolved; combined-head CI and the first normal bot ingestion run must still be checked before claiming operational acceptance.
- The original #90 schema/Fetch-now draft is superseded by the verified PR release record above. Its existing schema-copy facts do not establish capture parsing or attendance publication at that historical checkpoint.


## Attendance and chart display - 13 December 2026

Annual tenure now shows two-decimal year values and active-member counts beside each point, with internal horizontal scrolling on narrow screens instead of a visible dropdown table. Bow cohorts show member totals and percentages of the selected attended-member cohort. Staff overview totals count distinct positive-score members, with registrations secondary; recent shoots, event cards and member cards/profiles prioritise attendance. Future attendance stays unknown. The public catalogue membership total remains explicitly labelled as all memberships because its aggregate API does not provide distinct all-time attended members. Arrow histogram requests now allow the server’s existing 60-second processing budget instead of aborting at 15 seconds; backend query performance remains a separate concern. No sporting calculations, source records, roles or publication state changed. Released in [PR #92](https://github.com/Jesi-Jemison/Quiver/pull/92), squash `f82e6fc`. [CI run 49097300746](https://github.com/Jesi-Jemison/Quiver/actions/runs/49097300746) passed all 173 Node tests, browser checks at 320/390/430/1280px, migrations/SQL and importer E2E. Production app.js returned HTTP 200 with the point-label, bow-percentage and attendance-KPI markers. Next device check: reload the phone dashboard and inspect the same selected period; the arrow histogram backend timeout remains separately unverified.

## Login/data-loading repair - 13 December 2026

PR #91 merged as `c85222a` after all 172 Node tests and hosted migration/SQL/importer CI passed (run 49095759443). Owner account confirmation and Data Mage role were intact; a successful auth event coincided with PostgREST timeouts in `quiver_home_dashboard`. Staff startup now loads four core tables directly instead of the large aggregate RPC and unrelated fallback tables. Client requests have deadlines; expired sessions renew, and valid sign-ins survive subsequent data failures with an accurate message. Histogram requests forward caller JWTs and bypass shared caching for authenticated reads. No role grants, source facts or privacy boundaries changed. Actual owner password and phone were not used for testing; user retry is still the final device check.


## Continuation release - 13 December 2026

- **Staff annual observed-tenure chart is live:** #85 merged as `8efe7e3`; #87 mobile containment fix merged as `731ba0b`. Production app.js/styles.css were read back and contain the chart, wrapping tenure table and hidden chart-summary fix. Mean tenure uses global first positive attendance, distinct active members, category/date filters and each year's explicit cutoff. Exact values/counts are available without hover. Public/basic-member tenure and a separate club-DIV selector remain open.
- **Responsive synthetic browser acceptance:** 320, 390, 430 and 1280 px all render the chart and expanded values without page overflow or JavaScript errors. This found and fixed a global 680px minimum on hidden accessibility tables. It is not real-phone or real Member/Organiser account acceptance. Combined tenure/calculation Node suite: 165 passing tests. Hosted migration/SQL/importer CI for merged slices passed.
- **Normal Data Mage calculation staging is working:** #86 merged as `6cfd318`. Push run [49072186167](https://github.com/Jesi-Jemison/Quiver/actions/runs/49072186167) completed 594 scoped tasks: 217 members and 377 events, source revision 10177, cutoff 13 December. Run `cb943a73-82a1-4fd4-9d35-f84de37bf6f3` is reviewed, private and UNPUBLISHED. Independent SQL found zero mismatches across all 217 members for positive attendance, recorded registrations and first/last positive dates.
- **Review found a policy blocker:** v1 counts 48 zero-score registrations before first positive attendance across 29 members as member no-shows. This conflicts with #55. [PR #88](https://github.com/Jesi-Jemison/Quiver/pull/88), now merged after successful hosted CI, introduces `attendance-positive-baseline-v2`, eligible/prebaseline counts, expanded regression tests and refusal of v1 publication. Stage/review a fresh v2 run only after its migration is applied. Do not publish the reviewed v1 digest.
- **Capture ingestion remains held in #84:** its branch is reconciled with released tenure/mobile/calculation code and its new capture-only head `aff3e47` passed hosted CI. Production observation table remains absent after another migration call lost its execution runtime; do not retry blindly or claim success. Original source facts and website reads are unchanged.
- **Backlog preserved:** 10,178 legacy notifications remain queued; no attendance/derived publication or summary adoption. No new source scores, identities, sporting awards, role grants, bank details or range rules were activated. Production still has only two Data Mage role rows.
- The current continuation made concrete progress despite the earlier recorded failed attempts. No extra schedules were created. The isolated test sandbox was stopped after verification; all tested deliverables are committed.

**Next executable sequence:** obtain a functioning authorised migration execution path; apply the v2 baseline migration, stage/review/check/publish the new version through the normal bot workflow, then implement authorised UI/export adoption. Apply #84's separate capture migration before merging its workflow and running parse-only/historical capture. Continue public aggregate tenure, club-DIV filtering, actual role acceptance and the remaining rating/ranking/allocation/payment/weather workflows independently. Keep policy-dependent activation provisional.



**Held capture branch reconciliation:** #84 has been brought forward again to include the merged baseline-v2 guard and all current-main documentation; its head is `6b60ea5`. The combined-head CI is a new check, distinct from the earlier successful capture-only run. Production readback still confirms no observation table, no installed baseline-v2 start function, 594 ready staged tasks, zero publications and 10,178 retained legacy notifications.

## Implementation continuation - 13 December 2026

[PR #84](https://github.com/Jesi-Jemison/Quiver/pull/84), head `d7d290a`, is open and mergeable with successful [Source updater CI](https://github.com/Jesi-Jemison/Quiver/actions/runs/49055459718). It contains 16 files connecting checksum-verified private capture parsing, correction observations (including repeated-byte/reversion timestamps), bounded historical event capture, complete native-field correction detection, resumable attendance processing and review-digest-gated publication. See [the branch runbook](https://github.com/Jesi-Jemison/Quiver/blob/feat/capture-calculation-continuation/docs/CAPTURE_INGESTION.md).

Validation: 161 Node tests, complete PostgreSQL 18 migration chain, 20 SQL regression suites and importer E2E passed. All 18 real results and 34 real scorecard fixtures parse. The final A-B-A and stale-observation SQL regression passed locally and in hosted CI.

**Release blocked, not completed:** production migration calls stalled and their execution runtime was replaced. A subsequent read confirms `public.quiver_capture_observations` is absent and `quiver_captures.last_fetched_at` does not exist. Do not claim the migration or workflow execution occurred. Keep #84 unmerged until the additive migration can be applied through a functioning authorised connection, then merge its exact green head, run parse-only ingestion through normal automation Data Mage sign-in, stage/review/publish attendance and verify consumer adoption separately.

The connected computer became unavailable; the isolated test sandbox timed out after 40 minutes. All implementation is preserved on GitHub. No production credentials were extracted or user sessions impersonated. Tenure/period UI, independent ratings/rankings, target allocation, payments, weather and actual Member/Organiser/mobile acceptance remain incomplete.

The requested two follow-ups were saved for 14:04 and 15:04 Sydney. Their recorded attempts failed (started at 14:16 and 15:12 respectively), with no published result or chat reference. These failures do not establish any continuation work or successful notification delivery. Do not silently create additional schedules.

Next executable step: check production migration state before any retry; apply `supabase/migrations/202612130002_quiver_capture_ingestion.sql` from #84 if still absent, recheck CI/head, merge and dispatch the normal bot workflows. If connection remains unavailable, notify Jesi of the exact blocker and continue independent implementation through reviewed PRs.


Checked 13 December 2026, Australia/Sydney. This index supersedes conflicting dated checkpoints. [Production](https://swfa.jesicat.online) | [Roadmap](DATA_INTELLIGENCE_ROADMAP.md) | [Handover](HANDOVER.md).

## Repository and release reconciliation

- Reconciliation records merged in #83 (`728328c`). Removed the merged `phase3-schema` and `docs/reconcile-20261213` branches after verifying their work; at that checkpoint the branch list contained only `main`; the later #84 implementation branch is now open. The application baseline `32cf93f` had a successful Vercel deployment.
- The previously held bounded calculations/reviews branch merged in #76. #61 is closed and superseded, not an outstanding merge blocker.
- Access boundary #75 is merged and its production migration is installed. Anonymous SELECT on members, results, scorecards and ends is false. Anonymous usage of the new private schema is false. Actual Member/Organiser journeys and remaining #54 acceptance criteria still need verification; only two Data Mage role rows currently exist.
- Pipeline capture, anonymised fixtures, parser and schema/lifecycle work #78-82 are merged. The schema migration is installed, but merged pure lifecycle logic is not a running ingestion service.

## Production archive and additive pipeline copy

| Measure | Existing archive | New private pipeline |
| --- | ---: | ---: |
| Members | 217 | 217 |
| Events | 378 | 378 |
| Results / entries | 5,046 | 5,046 |
| Scorecards | 5,005 | 5,005 |
| Stages | 12,543 | 12,543 |
| Ends | 75,456 | 75,456 |

The new schema was empty at inspection. Executed the already-installed `quiver.migrate_from_public()` and `quiver.migrate_cards_from_public()` in a transaction that rejected any nonzero `quiver.reconcile()` difference before commit. All 65 year/measure groups matched. Separate checks found zero result score/rating/classification differences, zero stage source-total/distance/face differences, zero end mark/score differences and zero unlinked scorecards. A second invocation inserted zero rows. Existing public source records were not rewritten.

This is a verified archive copy, not a website cutover or continuous synchronisation. The migration functions use insert-on-conflict-do-nothing, so replay alone does not propagate later corrections. The new schema must stay private until correction handling, source provenance, stable identity, reviewed writes and consumer acceptance are complete.

## Work remaining, in execution order

| Priority | Work | Evidence / next completion criterion |
| --- | --- | --- |
| 1 | Connect captured pages to the rebuilt pipeline | 52 private captures; zero capture parse records and zero pipeline runs. Connect parser + lifecycle + authenticated transactional persistence; retain capture/version provenance and correct existing entries without duplicates. Prove unchanged replay, corrections, refused/shell pages and ambiguous identities. |
| 1 | Finish scorecard pipeline and historical infill | Use the 34 real anonymised scorecard fixtures; prove stage/end semantics, notes, incomplete cards and unknown layouts before infill. Results-only historical imports do not prove complete scorecard coverage. |
| 1 | Run and adopt bounded calculations (#55, Q03/Q28) | 10,178 legacy queued notifications; zero attendance runs/publications and zero derived versions at this checkpoint. Run through normal automation Data Mage sign-in, resume the same bounded run, review differences, publish attendance only and wire authorised consumers. Preserve unsupported legacy jobs. |
| 1 | Complete access and real-role acceptance (#54) | Backend boundary is released. Verify public, unlinked/linked Member, Organiser and Data Mage UI/API/export paths, Refresh now and event-type control; finish organiser comparison requirements. No real Member/Organiser acceptance claimed. |
| 2 | Period metrics and annual observed tenure (#55/#53) | Calendar-year/YTD/rolling-12-month contracts, positive attendance denominators and historical cutoffs; consume adopted versioned data. |
| 2 | Native metrics, independent rating and club ranking (#58/#59) | RGB/promotion preview functions are merged but unwired. Verify independent rating parity, cohorts, thresholds and source evidence before production; annual awards stay preview until club adoption. |
| 2 | Remaining source review and operational acceptance | Refresh current issue counts; do not reuse 6/7 December counts as live. Resolve evidence-backed award identities/layouts/notes, complete staff XLSX acceptance, SMTP/profile/mobile checks and League-default review. |
| 3 | Target allocation, paid practice and weather (#56/#57/#60) | Existing requirements remain open. Preserve separate booking/payment/attendance states; validate range and club policy, payee details and venue evidence before activation. |
| 3 | Retire legacy private source repository | Verify archive recovery and compare its five old PRs before retirement. This is a separate repository; no deletion or legacy deployment was performed. |

## Validation and limits

155/155 Node tests passed on inspected main. The latest source-updater CI for #82 succeeded (run 49049109185), covering the migration chain, SQL regressions and importer E2E. Production copy and acceptance checks above ran against the dedicated Quiver project. No new migration, derived publication, automatic promotion, new awards or website data-source cutover was performed in this reconciliation.

Normal automation Data Mage credentials are held in GitHub Actions secrets, not in this checkout. Database-admin access was used only for the additive archive copy and explicit verification; no user session was impersonated to bypass reviewed calculation publication.

