# Quiver current status

**Checked:** 5 December 2026, Australia/Sydney  
**Production:** [swfa.jesicat.online](https://swfa.jesicat.online)  
**Repository:** [Jesi-Jemison/Quiver](https://github.com/Jesi-Jemison/Quiver)  
**This file is the current status index.** Dated reports below are retained as evidence of the state at the time they were written. When they conflict with this checkpoint or the current handover, use this checkpoint.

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
2. **Complete the metric dependency and publication work (Q28/Q03).** Per-event and per-member completeness checks and the calculator publication pipeline remain unfinished; no sporting derived versions are published.
3. **Build and verify the calculations:** production has six registered metric definitions and 156 readiness evaluations, but zero published derived calculation versions. A read-only audit found 4,505 positive attended result rows, 512 registered no-show rows, and 4,482 distinct member/event attendance pairs. Existing legacy member summary fields disagree with recomputation for 13 lifetime counts, 22 no-show counts, and one each of first/last attended dates. These are discrepancy counts, not corrected outputs; trace the row-level reasons and migrate to versioned derived publication before overwriting or advertising them. Attendance, milestone, SWFA Rating and Shirewood Ranking evaluations remain rule-pending; the current production blockers include no verified complete held-event calendar, no versioned milestone engine, and no approved/published ranking or rating calculation. The signed-in Data Mage workspace was reached on 5 December, but the full dry-run RPC ended with a PostgreSQL statement timeout inside `quiver_reconciliation_rows()` while building the full arrow reconciliation. The expanded milestone audit also remained pending and produced no completed output. The workspace showed 8,600 queued jobs and zero published versions. Optimize or split the reconciliation and audit into bounded stages before retrying; do not publish until outputs complete and are reviewed. Implement versioned event/member dependencies, calculation workers and publication before presenting ranks/ties, PBs, improvement, participation/streak awards or annual standings as earned results.
4. **Complete the authorised export centre (Q08/Q09):** paginated CSV and all-time/date-range/per-event XLSX at separate table grains, with row-count and permission checks. The observed round and target CSVs are not a substitute.
5. **Finish live reconciliation acceptance (Q06):** use controlled examples to verify assignment, save, reopen, correction, reversal and provenance.
6. **Verify role-specific UX:** no Organiser role has been configured, and the signed-in dashboard has not been accepted for each role. Test both allowed actions and denials before enabling Organiser workflows.
7. **Review remaining member-facing presentation and signup flow** against Q21/Q24/Q25, including the expired/resend confirmation flow, filters, mobile views and saved changes.

### Legacy source archive and retirement

The old private `swfa-club-dashboard` repository and its annual workbooks are a separate source-evidence archive. Keep them private and do not delete them yet. The exact source ZIP has been uploaded to owner-only Drive and its reported checksum matches the local archive, but a fresh recovery download has not been verified. The five open PRs in that archived repository (#46 and #58–#61) still need a disposition. Track this gate in [the legacy source inventory](LEGACY_SOURCE_INVENTORY.md) and [issue #45](https://github.com/Jesi-Jemison/Quiver/issues/45).

## Branch status

There are no open pull requests. `main` has the event-type change from merged PR #47 and the current calculation notes. Nine non-main remote branch refs remain; their diffs are stale or superseded by newer main content, including the merged event-type feature branch. They have not been deleted, so the repository does not yet have a single-branch cleanup.

## Operational follow-up

- Rotate the Data Mage bot password that was shared in chat and replace the repository secret.
- Keep the scheduled source importer and on-demand historical infill as separate operations. The current production schedule is active; the requested latest-three check/proposal/recalculation/publication workflow is not yet complete end to end.
- Preserve private source captures, member exports, credentials and identity review details outside Git.

## Current references

- [Implementation handover](HANDOVER.md) — production counts, recent actions, current next steps.
- [Data intelligence roadmap](DATA_INTELLIGENCE_ROADMAP.md) — prioritised feature backlog.
- [Full implementation plan](QUIVER_FULL_IMPLEMENTATION_PLAN.md) — requirements and acceptance criteria.
- [Legacy source inventory](LEGACY_SOURCE_INVENTORY.md) — archive preservation and retirement gates.

