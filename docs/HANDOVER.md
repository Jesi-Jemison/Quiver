# Quiver implementation handover

Updated 3 December 2026, Sydney. Start here, then read DATA_INTELLIGENCE_ROADMAP.md, QUIVER_FULL_IMPLEMENTATION_PLAN.md and METRIC_DEPENDENCY_ARCHITECTURE.md. Read current GitHub main before editing; this handover is a checkpoint, not permission to overwrite newer work.

## Automatic importer status (4 December 2026)

- Source import (`.github/workflows/source-import.yml`, PR #23, merged) runs Thu/Fri/Sat 20:00, Sun 12:00 and Mon 18:00 Sydney. Secrets `QUIVER_BOT_EMAIL` / `QUIVER_BOT_PASSWORD` (a Data Mage account) are set; a manual apply run succeeded: 93 planned, 93 already present, 0 written, stopped null. The password was shared in chat: rotate it and update the secret.
- Migration 0004 (registration entry details) is applied to production.
- Fixed: the live UpcomingEvents.aspx is a list layout, not table rows; registers were previously dropped (`register_without_event`). Parser v2 handles it; register/results title matching ignores league wording. The scheduled cycle rechecks the six newest shoots and fetches missing scoresheets for all of them.
- Not yet verified live after the parser fix: that the 06/12 register (SWFA 43) is recorded. Check the next Actions run report (`register` events, `review_codes`).
- Event source replay (4 Dec, read-only check against production): 376 events have results. 241 have captured result headings, all single-type, and every one already matches its event row (0 to fill, 0 disagreements, 0 mixed). 135 events (2014-2026, mostly 2020-2024) have no captured heading and stay unknown by design; none of their names say league or non-league. Nothing to apply; setting those 135 needs a Data Mage decision or another evidence source.
- Role gates and exports (4 Dec, production): as signed-out and as a signed-in user with no staff role, `quiver_staff_export_page`, `quiver_prepare/review/commit_admin_change`, `quiver_admin_columns` and direct inserts into `quiver_events` are all refused (42501 or the function's own denial); private `quiver_result_source_details`, `quiver_upcoming_registrations` and `quiver_user_roles` return nothing to them. Public `quiver_results` (5,017 rows) is readable by everyone, as designed. All 46 `quiver_*` tables have RLS on. The live "Verify staff exports" workflow (Data Mage bot) passed: anonymous denied; counts members 217, events 378, results 5,017, scorecards 4,976, stages 12,485, ends 75,108, native history 2,563 (the run takes about 16 minutes). Not tested: the Organiser role (no Organiser row exists in `quiver_user_roles`; only 2 Data Mage accounts) and the dashboard UI while signed in as each role.
- Unmatched scorecards (4 Dec): the 26 "Unmatched scorecard" issues were archers with a stored scorecard but no result row at four older shoots (30 Jun 2019, 26 Jan 2025, 20 Apr 2025, 1 Jun 2025). They were skipped because an unshot distance is one cell spanning three columns, which the parser rejected (`result_row_width`). Parser fixed; a one-off `backfill` input on Source import (results ids) planned 109 additive changes with 0 review items and wrote 108 on apply: +26 results (5,017 total), every card now has a result, all results have a competition division. 21 of the new rows have all-zero scorecards and are recorded as "Registered, did not attend", as elsewhere. The 26 stale issue rows are still in `quiver_data_quality`; clear them in Data Mage.
- Old unrelated-history branches were deleted by the owner; only `main` and `feature/quiver-permissions-and-scorecard-ux` (unchecked, looks superseded) remain.
- Other unmerged `codex/*, `fix/*`, `feat/*`, `ui/*` branches and draft PR #28 were not merged; check each against main first.

## Verified release

- Repository: Jesi-Jemison/Quiver (public). Production: https://swfa.jesicat.online.
- PR #26 merged: 37a6ec1068dfa8897b7c2a35d4996abb4a6f7ce4. Production deployment dpl_AcbdscX4nzUz3fGqtWppQm1wgAGn READY and aliased to production; served release marker and source coverage asset verified.
- Migrations through 202612030012_quiver_idempotent_enrichment.sql applied to production. Do not blindly reapply them.
- 4,991 results have native %GMB, header Division and actual shooting score context. 3,726 Classification labels.
- 2,136 historic adjusted totals preserved alongside actual/handicap/allowance. Native score is never overwritten.
- 4,976 cards, 12,485 structured stages, 75,108 original ends unchanged.
- Native history: 2,563 separate entries; 203 of 217 member identities verified.
- Data Coverage has live counts, observed round/target CSVs and Data Mage-only award identity review CSV.
- Validation: 116 Node tests, eight PostgreSQL suites, GitHub Actions success and authenticated production Data Mage API checks. Anonymous private summary access denied (401).
- No visual browser acceptance was performed for PR #26. Do not claim it.
- One-off duplicate login removal completed earlier; reusable login deletion explicitly out of scope.

## Open evidence and concrete next tasks

### Local continuation checkpoint - 3 December 2026

Implemented a read-only captured-heading aggregation proposal command and reviewed apply integration on `codex/event-heading-replay-20261203`; see [replay instructions](EVENT_SOURCE_REPLAY.md). It aggregates stored result source headings, retains manual overrides, keeps unknown/mixed types explicit, deduplicates source lists and records contributing result IDs. Existing event edits stop stale proposals; new-row collisions are skipped. All 123 Node tests passed (seven added). No migration is needed. Production replay, signed-in saves and source/export parity remain unverified: this local session has no configured Quiver/Supabase credentials. Regenerate after concurrent importer/enrichment activity; source reads are not a database snapshot. The app project/attachment tools returned errors, so checkout attachment could not be confirmed. A fresh Git checkout is at `C:\workspace\quiver-continuation-20261203`; current main remains authoritative.

Next: review/merge this slice, generate and review the private proposal with the secure Data Mage environment, apply through existing audited RPCs and verify event-source coverage. Continue member grouping/per-round results and the export centre independently of that access blocker. Existing importer PR #23 remains open and untouched. The requested immediate automation returned an inline prompt, so work ran in this conversation; it did not start a separate background worker. The existing 19:30 and 21:30 schedules were not changed.

1. **Finish event source aggregation.** Read-only check at release found only ONE row in quiver_event_source_details even though result_source_details contains historical source_shoot_type/session headings. Build guarded, audited aggregation from captured evidence into canonical event source facts. Preserve Data Mage overrides, including same-as-source overrides. Mixed headings produce mixed; absent headings remain unknown. No title-only inference or score edits. Verify all applicable events and export/UI parity.
2. **Export centre (Slice D, Q08/Q09).** Staff-authorised complete paginated CSV member/event/result lists and per-event CSV; then date-range/all-time XLSX with separate Members, Events, Results, Scorecards, Stages, Ends, Native history, Catalogues and calculation/coverage metadata sheets as appropriate. Preserve grain, stable join IDs, source actual/adjusted totals, %GMB, DIV versus Bow Type, class/gender, round and stage dimensions. Protect formula-like values; avoid multiplied totals; verify exports over one API page and date boundaries. Calculation blanks have explicit status. Existing two catalogue CSVs do not satisfy this export centre.
3. **Reconciliation (Slice C, Q06).** Exercise search/member-number/event/date assignment, persisted save/reopen/reversal and provenance with authorised controlled fixtures. 26 unmatched-source issues are review candidates, not permission to invent or assign identities. Do not fabricate member numbers.
4. **Calculation publication (Q03/Q13/Q14).** Extend reusable dependencies to event/member/cohort. Implement versioned actual-score compatible-format day ranks, ties/cohort exclusions, strict historical PBs and named percentage-point improvements. Bounded worker, stale source rejection, atomic publication and evidence. Do not count alphabetical source position as place.
5. **Attendance (Q15-Q17).** Thresholds 1/5/10/25/50/100/200/300/400/500/600/700/800/1000; one attended club event once. Weekly 4/10/20 distinct Sydney weeks. 90% calendar-year held events; current year progress only. Preserve separate five-League marker and 50% record eligibility. Calendar completeness/policy can block certified awards, but not implementation or provisional explained counts.
6. **Improvement / settings (Q18-Q20).** Shoot-on-shoot and rolling 3/6/12/18/24 month views with explicit sample/comparability gates; guided SWFA Rating policy preview/version/review; independently versioned annual Shirewood Ranking. Unknown coefficients and unapproved eligibility defaults stay draft.
7. **Remaining operations / UX.** Source update automation and missing-event discovery (especially 2021), full 2026 reconciliation, confirmation email SMTP/template/resend, profile/member/chart/mobile/milestone UI live acceptance. See full roadmap rather than dropping older requests.

## Blockers that must not stall independent work

- 14 award source identities need exact native identity confirmation: review CSV in Data Coverage. Do not assign by fuzzy name or report missing histories as zero.
- Six 2016 cards / 18 stages state 122cm No X without target type. Keep type null; manual recorder verification, not endless re-scraping or assuming WA.
- Native imported result tables supply no explicit Place/Rank. Local calculated ranks remain separate from native ranks; optional national ranking importer is not implemented.
- Official round alias validation, SMTP/domain setup, approved coefficient values, tiny-cohort/percentile policy and full held-event calendar may require decisions. Build drafts/evidence/status where possible and move to independent work.
- Credentials stay outside public Git and automation prompts. Use existing authorised secure environment or connected tools. If unavailable, record access blocker and continue with code/tests/docs; do not ask for a new login repeatedly.

## Independent systems and safety

Keep Native Archer's Diary metrics, SWFA Rating, Shirewood Ranking, Milestones and Data Coverage independently versioned. Annual ranking settings cannot alter native facts, historical performance ratings or unrelated earned milestones. Every metric declares evidence/completeness/sample dependencies, distinguishes missing from zero and routes deduplicated remediation. Every value traces to source/policy/calculation versions.

Preserve original IDs, scores, URLs, arrow marks, source capture hashes and audit history. Public repository must contain no raw member exports, captures, private reports or credentials. Restrict export/admin endpoints and test role denials.

## Recovery and delivery

Private snapshots are in Supabase bucket quiver-source-archive (captures/sha256.html, URL manifests, historical-enrichment/report.json, combined-stage-enrichment/report.json, award reports and per-member evidence). Verify hashes on replay. Do not assume the old source archive observation table contains captures.

Named Vercel sandbox quiver-historical-enrichment was intentionally stopped after acceptance to release resources; latest snapshot snap_XWLAgebM137IE9XXE9GJCe9RiPeH. Resume by name if needed; do not reuse stopped session IDs. Local editable checkout work/Quiver-integrated has no .git; GitHub main is authoritative. Prefer a fresh checkout/worktree and preserve unrelated branch changes.

Use short branches/PRs, relevant meaningful tests, complete migration-chain checks and production verification. Record code committed vs merged vs migrated vs live separately. If blocked, record exact reason/evidence/next unblock action, select the next independent task and continue. Do not make up missing facts or bypass role/approval constraints.

## Scheduled continuation requested

Two one-off Work Mode continuation runs requested for 3 December 2026 at 19:30 and 21:30 Australia/Sydney. The later run must read current main, PRs and this handover and continue from the earlier run's checkpoint, avoid overlapping edits or duplicate jobs, and advance the first unblocked task. Record completed work, tests, release state and blockers in this file and the roadmap at the end of each run. Actual automation creation/status is confirmed separately by the task service.

### Member directory continuation - 3 December 2026

PR #30 (replacement for conflicted #29) adds combined Bow Type, club Division, Gender and Class grouping to the displayed directory page, plus a bounded public DIV projection with explicit same-date conflicts. Source projection and UI code are committed to a review branch only; migration `202612030013` is not applied and live UI is not verified. Node suite: 118/118 on the pre-#27 main, including new grouping and multi-page tests. PR #27 merged after that baseline; rerun the full suite against its merged main before release. Production read-only SQL still showed one canonical event source row; the captured-heading proposal has not been applied. PR #23 remains open.

Next executable actions: validate the new SQL projection in an isolated PostgreSQL fixture and test anon/member role reads, reconcile the branch against latest main, then finish per-result round/stage details and staff export centre. Replay PR #27's source proposal through the authenticated reviewed Data Mage path; do not infer live parity from its merge.

### Individual result and stage display continuation

Stacked on PR #30, a follow-on branch replaces the summed round-name columns in Event Results with one row per stored result and a separate source stage breakdown. Each source stage retains its own round label, order, distance, target dimensions and source total. Actual and adjusted result totals remain separate. PB is labelled Not calculated; Classification is not an issued award. Additive migration `202612030014` extends the existing public source projection with source and verified stage totals. The local focused UI suite passed 36/36 and the migration applied in an isolated PostgreSQL cluster; production has not received it. The full standalone migration chain applied through `0013`, but its pre-existing intelligence regression stopped at `Private rows leaked through RLS` under standalone mode. Investigate that fixture independently before claiming the SQL suite passes.

### Staff export continuation

Stacked on the Event Results slice, `202612030015_quiver_staff_export_page.sql` adds an authenticated Organiser/Data Mage-only, 250-row RPC with separate Members, Events, Results, Scorecards, Stages, Ends, Native History, catalogues, Coverage and Calculation Versions grains. `scripts/export-quiver.mjs` produces paginated CSV lists, per-event CSV and all-time/date-range/event XLSX workbooks in ignored `.private-data/exports`. [Usage and scope](STAFF_EXPORTS.md). The isolated SQL fixture passes role denial, 251-event pagination and inclusive dates. Node fixtures pass duplicate-ID, formula text, Unicode, null/zero, workbook splitting and raw %GMB cases; a sample archive and XML parsed. No production migration, live authenticated export, Excel visual inspection or atomic cross-page snapshot is claimed. Next executable action: review the export RPC security and date semantics, verify against a controlled live staff account, then merge the stacked PRs in order and apply migrations through the reviewed release process.

**Current review chain:** [PR #30](https://github.com/Jesi-Jemison/Quiver/pull/30) member grouping on main; [PR #31](https://github.com/Jesi-Jemison/Quiver/pull/31) individual results on #30; [PR #32](https://github.com/Jesi-Jemison/Quiver/pull/32) staff exports on #31. All three are open and mergeable at the last check. #29 was closed as a superseded Windows line-ending/conflict upload. #23 remains open; a separate active Vercel sandbox was inspecting its importer, so do not reuse that concurrent sandbox. Full stacked Node suite: 129/129. The local isolated database accepted migrations 0013-0015; targeted export SQL passed. The standalone historical `intelligence-regression.sql` stopped at an RLS assertion after the complete migration chain, so the whole SQL suite is not green. The current execution host has no `SUPABASE_*`/Quiver token variables. Connected Supabase read-only access found one canonical event source row after #27 merged, so its reviewed replay is still pending. No new code from this chain is merged, migrated or verified in production.


### Source assignment identity follow-up

PR #33 stacks after #32. Migration 0016 gives exact member number precedence over a colliding name and compares canonical source aliases in duplicate detection. An isolated PostgreSQL fixture passed exact and ambiguous cases. No production assignment or migration occurred; this host lacks a Data Mage token. Next: review and merge #30-#33 in order, apply migrations 0013-0016 through authorised release, then review live unmatched issues with a Data Mage session and submit only evidence-backed assignments. The separate historical RLS fixture is not green.


### Code merge checkpoint, 3 December 2026

PRs [#30](https://github.com/Jesi-Jemison/Quiver/pull/30), [#31](https://github.com/Jesi-Jemison/Quiver/pull/31), [#32](https://github.com/Jesi-Jemison/Quiver/pull/32), and [#33](https://github.com/Jesi-Jemison/Quiver/pull/33) merged in dependency order to main, ending at merge commit `d05b2b2a67dbaac82a9f050f4c00fa1c413739a1`. Their Vercel head statuses were successful before merge. Code is merged, but migrations 0013-0016 have not been applied to production and authenticated live behaviour has not been verified. The isolated targeted SQL fixtures passed; the historical standalone RLS regression remains failing, so the whole SQL suite is not green. PR #27's reviewed source proposal is also still unapplied to production. Next executable action: resolve the historical RLS fixture, perform an authorised migration release and Data Mage reviewed source replay, then verify live role gates, multi-page exports, event/result parity and unmatched assignments. Preserve PR #23 importer work independently.


### Production schema release and acceptance checkpoint, 4 December 2026

Migrations 0013-0016 were applied to the Quiver Supabase project after a normal isolated PostgreSQL server applied all 35 main migrations and passed `intelligence-regression.sql` plus eight focused SQL regression files. The earlier standalone-mode RLS failure was a harness/environment result, not reproduced under normal server execution. The full Node suite passed 129/129 in a separate release sandbox. [PR #35](https://github.com/Jesi-Jemison/Quiver/pull/35) merged and its grant migration applied after a live catalog check found anonymous EXECUTE on the staff export RPC. Production now reports anonymous EXECUTE false, authenticated EXECUTE true, and zero source assignments. The public member Division projection returns 217 bounded rows; seven event source details exist, five League and two Non League, but no complete captured-heading replay or manual-override parity has been verified. This is schema and limited read verification, not authenticated browser acceptance. A separate importer sandbox was not reused.

Next executable action: obtain the authorised Data Mage session through the existing secure environment, run PR #27's proposal and reviewed apply with manual overrides retained, then verify public/Member/Organiser/Data Mage UI, result and stage parity, staff exports across pages and inclusive dates, and evidence-backed source assignments/rollback. PR #23 remains separate. Do not claim the 26 unmatched source issues resolved from zero assignments.
