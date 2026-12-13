# Quiver current status

> Current status: [13 December reconciliation](CURRENT_STATUS.md). This supersedes conflicting release, branch, queue and access statements below; dated sections remain historical evidence. PR #61 was superseded by merged #76; #75 access boundary and #82 schema are released. The private archive copy is reconciled; ingestion and calculation publication remain unfinished.

## Authoritative update - 6 December 2026

The [consolidated review/implementation plan](RECOMMENDATIONS_IMPLEMENTATION_PLAN_20261206.md) and [latest handover](HANDOVER.md) supersede conflicting older checkpoints below. Reports: [UI/mobile](DESIGN_UI_MOBILE_REVIEW_20261206.md), [infrastructure](INFRASTRUCTURE_PERFORMANCE_REVIEW_20261206.md), [queue runbook](CALCULATION_QUEUE_REVIEW_20261206.md), [privacy](DATA_PRIVACY_REVIEW_20261206.md).

Backend migration `20261206041206` applied and catalog verified; PR #61 unmerged; frontend fixes not deployed; no new sporting publication. Legacy queue 8,602, derived versions 0; new attendance runs/publications 0/0; supersession eligible/applied 0/0. Source counts remain 217/378/5,017/4,976/75,108 (members/events/results/cards/ends). Event types now 363 League/15 Non League, 13 manual overrides. #54 access leak, complete queue replacement and real-role/phone acceptance remain open. Historical data statements below retain their original checkpoint dates.


**Checked:** 7 December 2026, Australia/Sydney  
**Production:** [swfa.jesicat.online](https://swfa.jesicat.online)  
**Repository:** [Jesi-Jemison/Quiver](https://github.com/Jesi-Jemison/Quiver)  
**This file is the current status index.** Dated reports below are retained as evidence of the state at the time they were written. When they conflict with this checkpoint or the current handover, use this checkpoint.

> 7 December checkpoint. [PR #62](https://github.com/Jesi-Jemison/Quiver/pull/62) is merged as `4b0bf7a` and live. SWFA 43 has 29 registered, 26 attended, 3 no-shows and 9 awards across 8 claims rows. Production has 48 captured end notes from the two reference shoots. [Draft PR #61](https://github.com/Jesi-Jemison/Quiver/pull/61) remains open. The legacy queue has 9,304 queued notifications and 0 derived versions. Independent Rating is still pending. See the [rating work prompt](QUIVER_RATING_PARITY_WORK_PROMPT.md). The figures below are dated checkpoints.
>
> Update 5 December midday: see the "Checkpoint 5 December 2026, midday" section of HANDOVER.md for the Refresh-now button, importer schedule, event-type corrections and the pending round relabel/reconciliation migrations.

## What is already in production

### All-year event and result archive

The live event archive was checked directly on 4 December. Its year filter contains every year from 2014 through 2026, and the archive contains 376 recorded events:

| Year | Events |
| --- | ---: |
| 2014 | 17 |
| 2015 | 35 |
| 2016 | 30 |
| 2017 | 25 |
| 2018 | 25 |
| 2019 | 34 |
| 2020 | 26 |
| 2021 | 16 |
| 2022 | 13 |
| 2023 | 32 |
| 2024 | 37 |
| 2025 | 43 |
| 2026 | 43 |
| **Total** | **376** |

This confirms visible event coverage for all 13 years; it does not certify that every source field, award identity, event classification, or arrow has complete evidence.

The production handover records **5,017 results, 4,976 scorecards, 12,485 stages, 75,108 ends, 378 event rows and 217 members**. The event-row count includes two future events; 376 events have results. Imported result coverage is through 29 November 2026. The scheduled source importer is active, and the latest manual apply was an unchanged replay (93 planned, 93 already present, 0 written).

### Current data handling

- Public browsing of events, results, milestones and scorecards is enabled. The audited event-type control is merged in PR #47 and its Vercel deployment check passed. It is available to Organisers and Data Mages; other record changes and private source review remain restricted to Data Mages. Role-specific live UI acceptance remains open.
- All 46 `quiver_*` tables have row-level security enabled. Staff export and write-gate denial checks passed for signed-out users and signed-in users without a staff role.
- Member IDs are generated Quiver IDs, not official SWFA membership numbers. Member/source matching and milestone calculations remain provisional where the club has not verified the evidence or rule.
- The production source updater is scheduled. The source workbook remains a dated snapshot; it is not the live feed.

## What is actually outstanding

### Data review and coverage

1. **Review source/data-quality items:** 817 “Ends need review” rows; one incomplete 29 November scorecard; one new archer; one unknown result layout; one session/round mismatch; and 14 award-history identity matches still needing confirmation. Review the 2016 cards with 18 stages whose source omits target type; do not infer a face type.
2. **Clear the 26 stale “Unmatched scorecard” notices** in Data Mage. Their missing result rows were backfilled on 4 December; verify the records before clearing the old issue rows.
3. **Apply the approved event-type rule.** The 135 rows were unknown in the 5 December production check. The user has now approved League as the default and Non League when the event title contains “non-league” or “non league”. The backfill is applied in production: all 378 events have a type (376 League, 2 Non League, 0 blank), and both Non League values match event titles. The audited event-list toggle, title-based importer rule, override persistence and documentation are merged in PR #47; its Vercel deployment check passed. A six-week saved-title sample covered six events; all six matched, with zero non-manual mismatches. Confirm live control saving under Organiser and Data Mage roles.
4. **Finish archive-wide, per-field QA.** The live site confirms year-level event/result coverage; it does not establish that every event field, scorecard, award, or source relationship has been reconciled.

These are review and evidence gaps, not a remaining bulk capture of the 2014–2026 event archive.

### Product and calculations

1. **Accept the event-list control (Q07).** The title/default rule and 378 classifications are in production. PR #47 is merged and the Vercel deployment check passed. Verify the live list control, audited save, and role access for Organiser and Data Mage; no Organiser role is configured yet.
2. **Complete the metric dependency and publication work (Q28/Q03).** Production has six registered metric definitions and 156 readiness evaluations (25 ready, 27 missing evidence, 104 rule pending), but zero published sporting derived versions. Per-event/member completeness checks, bounded calculation workers and atomic publication remain unfinished.

3. **Build and verify the calculations.** A read-only attendance and milestone pass over stored results found 4,505 positive Attended result rows, 512 zero-score registrations and 4,482 distinct member/event attended pairs. 202 of 217 members have a positive attended result; 15 have none. Using the approved lifetime thresholds (counting one distinct event once, positive scores only), qualifying member counts are: 1 = 202; 5 = 121; 10 = 90; 25 = 53; 50 = 35; 100 = 7; 200 = 1; 300–1,000 = 0. First crossing dates are 27 Jul 2014, 14 Sep 2014, 23 Nov 2014, 17 May 2015, 2 Oct 2016, 6 Sep 2020 and 22 Mar 2026 respectively through 200. Separately, 121 members have at least five League shoots (earliest crossing 14 Sep 2014; highest observed count 224). These are provisional read-only counts, not persisted milestone awards, club-validated evidence or published results.

   Existing legacy member summary fields still differ from recomputation for 13 lifetime attended-event values, 22 no-show values, and one each of first/last attended dates. Do not overwrite those fields until row-level causes are understood and the versioned publication path is complete.

   PR #48 was squash-merged to main as `920310c5bb7744871606bb120edc5b5f27488b80`; its CI run passed the whole Node suite, migrations/database regressions and importer end-to-end test. Production migration `20261204142129_optimize_quiver_reconciliation_rows` is applied. The optimized reconciliation function returns the same prior totals: 5,021 groups, 2,255 reconciled, 338,307 expanded verified arrow marks, 2,285,640 points, 0 unknown marks and 10,983 unverified ends. This expanded reconciliation grain is not the public result-summary count (337,077 arrows); reconcile that difference before using expanded totals as published dashboard totals.

   The app's authenticated “Generate dry-run report” still returns `canceling statement due to statement timeout` after the function optimization. No complete dry-run or expanded milestone audit was produced. The workspace still shows 8,600 queued jobs and zero published versions. Next: split the UI report into bounded stages, measure each authenticated request under its 8-second statement timeout, then run and review the supported metric groups individually. Do not publish until the complete source/calculation version and discrepancy checks pass.

4. **Complete the authorised export centre (Q08/Q09):** paginated CSV and all-time/date-range/per-event XLSX at separate table grains, with row-count and permission checks. The observed round and target CSVs are not a substitute.
5. **Finish live reconciliation acceptance (Q06):** use controlled examples to verify assignment, save, reopen, correction, reversal and provenance.
6. **Verify role-specific UX:** no Organiser role has been configured, and the signed-in dashboard has not been accepted for each role. Test both allowed actions and denials before enabling Organiser workflows.
7. **Review remaining member-facing presentation and signup flow** against Q21/Q24/Q25, including the expired/resend confirmation flow, filters, mobile views and saved changes.

### Legacy source archive and retirement

The old private `swfa-club-dashboard` repository and its annual workbooks are a separate source-evidence archive. Keep them private and do not delete them yet. The exact source ZIP has been uploaded to owner-only Drive and its reported checksum matches the local archive, but a fresh recovery download has not been verified. The five open PRs in that archived repository (#46 and #58–#61) still need a disposition. Track this gate in [the legacy source inventory](LEGACY_SOURCE_INVENTORY.md) and [issue #45](https://github.com/Jesi-Jemison/Quiver/issues/45).

## Branch status

There are no open pull requests. PR #47 (event-type rule) and PR #48 (reconciliation runtime optimization) are merged to `main`; PR #48's migration is also applied in production. Main is at `920310c5bb7744871606bb120edc5b5f27488b80` before this documentation update. Ten non-main remote refs remain: the merged PR #48 branch plus nine stale/superseded refs. No changes from those refs are known to be required; this environment has no GitHub branch-delete capability, so branch cleanup remains open.

## Operational follow-up

- Rotate the Data Mage bot password that was shared in chat and replace the repository secret.
- Keep the scheduled source importer and on-demand historical infill as separate operations. The current production schedule is active; the requested latest-three check/proposal/recalculation/publication workflow is not yet complete end to end.
- Preserve private source captures, member exports, credentials and identity review details outside Git.

## Current references

- [Implementation handover](HANDOVER.md) — production counts, recent actions, current next steps.
- [Data intelligence roadmap](DATA_INTELLIGENCE_ROADMAP.md) — prioritised feature backlog.
- [Full implementation plan](QUIVER_FULL_IMPLEMENTATION_PLAN.md) — requirements and acceptance criteria.
- [Legacy source inventory](LEGACY_SOURCE_INVENTORY.md) — archive preservation and retirement gates.

