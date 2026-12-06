# Quiver repo guidance

For current production counts, year-by-year archive coverage and open work, use [docs/CURRENT_STATUS_20261204.md](docs/CURRENT_STATUS_20261204.md) and [docs/HANDOVER.md](docs/HANDOVER.md). Dated audit notes are evidence of their own checkpoint, not current backlog.

- This is a new codebase. Do not edit or deploy the existing `swfa-club-dashboard` repository as part of work here.
- Keep member data, workbook files, generated IDs/registers, exports, and source captures outside Git. `.private-data/` is ignored intentionally.
- Preserve the supplied original member names, results URLs, scorecard URLs, and source provenance when transforming data.
- Generated six-digit IDs are dashboard identifiers only. Do not describe them as official club membership numbers.
- Attendance semantics: score greater than zero attended; score zero registered but did not attend; no event row means no registration is recorded.
- `M` equals zero points; `X` equals ten and remains a distinct mark. Unknown, blank, or unverified arrows are not misses.
- The source workbook is a snapshot through 22 November 2026; label it as such and do not describe the workbook itself as a live feed. The production dashboard has a separate scheduled source importer; see the current handover.
- Keep new database objects additive and prefixed `quiver_`. Do not modify or delete existing `swfa.*` records.
- Access policy (6 December, issue #54) supersedes the former public full-history guidance: public club aggregates, safe de-identified results/scorecard summaries, calendar and milestone catalogue; signed-in Member basic directory and approved own profile; Organiser/Data Mage all-member performance; Data Coverage, private source review and database administration Data Mage only. Enforce server-side as well as navigation. This is the required policy; current enforcement gaps are documented in docs/DATA_PRIVACY_REVIEW_20261206.md. The dedicated event-type control remains Organiser/Data Mage-only. Never put service-role keys in browser code, Git or client variables.
- First seen / First Club Shoot means the first positive-score attended event, never the first registration. Keep registration dates separate. Use explicit reporting cutoffs and preserve native source facts.
- Start with docs/RECOMMENDATIONS_IMPLEMENTATION_PLAN_20261206.md and its linked review/runbook/release ledger. Backend migration 20261206041206 is applied; PR #61 is unmerged, and attendance publication/adoption is not verified live. Do not rerun the migration or clear the legacy queue.
- Mark milestone results provisional until the club validates the corresponding rule and evidence.
