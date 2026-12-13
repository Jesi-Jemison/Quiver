# Quiver repo guidance

For current production counts, year-by-year archive coverage and open work, use [docs/CURRENT_STATUS.md](docs/CURRENT_STATUS.md) and [docs/HANDOVER.md](docs/HANDOVER.md). Dated audit notes are evidence of their own checkpoint, not current backlog.

- This is a new codebase. Do not edit or deploy the existing `swfa-club-dashboard` repository as part of work here.
- Keep member data, workbook files, generated IDs/registers, exports, and source captures outside Git. `.private-data/` is ignored intentionally.
- Preserve the supplied original member names, results URLs, scorecard URLs, and source provenance when transforming data.
- Generated six-digit IDs are dashboard identifiers only. Do not describe them as official club membership numbers.
- Attendance semantics: score greater than zero attended; score zero registered but did not attend; no event row means no registration is recorded.
- `M` equals zero points; `X` equals ten and remains a distinct mark. Unknown, blank, or unverified arrows are not misses.
- The source workbook is a snapshot through 22 November 2026; label it as such and do not describe the workbook itself as a live feed. The production dashboard has a separate scheduled source importer; see the current handover.
- Keep new database objects additive and prefixed `quiver_`. Do not modify or delete existing `swfa.*` records.
- Access policy (6 December, issue #54) supersedes the former public full-history guidance: public club aggregates, safe de-identified results/scorecard summaries, calendar and milestone catalogue; signed-in Member basic directory and approved own profile; Organiser/Data Mage all-member performance; Data Coverage, private source review and database administration Data Mage only. Enforce server-side as well as navigation. This is the required policy; the #75 backend boundary is released; remaining role/UI acceptance is tracked in docs/CURRENT_STATUS.md; docs/DATA_PRIVACY_REVIEW_20261206.md retains the original findings. The dedicated event-type control remains Organiser/Data Mage-only. Never put service-role keys in browser code, Git or client variables.
- First seen / First Club Shoot means the first positive-score attended event, never the first registration. Keep registration dates separate. Use explicit reporting cutoffs and preserve native source facts.
- Start with docs/CURRENT_STATUS.md, then the consolidated implementation plan and queue runbook. PR #61 is closed and superseded by merged #76. Bounded attendance and terminal-state migrations are applied, but publication/adoption is unverified. The new private pipeline archive copy is reconciled; it is not yet a continuously updated data source. Do not rerun schema migrations, switch website reads prematurely or clear the legacy queue.
- Mark milestone results provisional until the club validates the corresponding rule and evidence.
