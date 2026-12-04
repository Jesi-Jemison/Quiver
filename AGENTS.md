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
- Dashboard, event, result, milestone, and scorecard reads are public by user request. Keep source review and data-quality tables private; require authentication and the Quiver admin allowlist for record changes. The dedicated event-type control may be used by Organisers and Data Mages only; it cannot edit other fields. Never put a service-role key in browser code, Git, or Vercel client variables.
- Mark milestone results provisional until the club validates the corresponding rule and evidence.
