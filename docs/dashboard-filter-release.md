# Shared dashboard filters and release

- Overview has one top-level date range, class, bow division and gender selection. All five KPIs and every visual below use that selection.
- Memberships (Total) counts distinct registered members in matching results; the unfiltered default includes all imported member records.
- Memberships (Active) counts matching members with a positive score in the 12 months ending at the selected end date (capped at the snapshot date). The start date also bounds that evidence.
- Events counts distinct matching shoots. Without category filters, events with no result rows remain included in the selected date range.
- Accuracy is the sum of verified arrow points divided by ten times verified arrows. No average-of-averages is used; empty selections show no accuracy.
- Arrows sums verified arrow counts from matching result records.
- One activity trend remains; the duplicate annual activity chart was removed.
- Bow divisions use full-width columns with a dedicated icon and wrapped label. Each attended member is assigned their most frequent division by distinct matching events; ties use the division name.
- Arrow distribution uses a read-only Vercel endpoint with existing public RLS. It matches card/event/member/round, deduplicates ends, counts M as zero and X as ten, and excludes blanks and non-Verified ends. Results are cached briefly in memory; no new database objects or writes are introduced.
- Archer Profile moved to the sidebar footer immediately above Sign Out. The database status now uses compact Last Updated text.
- Existing profile, modal, navigation and icon changes in PR #15 are included in this release by user instruction.
- Validation command: node --check app.js && node --check api/dashboard-arrows.js && node --test tests/ui-regression.test.mjs
