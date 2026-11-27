# Quiver repo guidance

- This is a new codebase. Do not edit or deploy the existing `swfa-club-dashboard` repository as part of work here.
- Keep member data, workbook files, generated IDs/registers, exports, and source captures outside Git. `.private-data/` is ignored intentionally.
- Preserve the supplied original member names, results URLs, scorecard URLs, and source provenance when transforming data.
- Generated six-digit IDs are dashboard identifiers only. Do not describe them as official club membership numbers.
- Attendance semantics: score greater than zero attended; score zero registered but did not attend; no event row means no registration is recorded.
- `M` equals zero points; `X` equals ten and remains a distinct mark. Unknown, blank, or unverified arrows are not misses.
- The workbook is a snapshot through 22 November 2026. Label it as a snapshot and never claim it refreshes automatically.
- Keep new database objects additive and prefixed `quiver_`. Do not modify or delete existing `swfa.*` records.
- Dashboard, event, result, milestone, and scorecard reads are public by user request. Keep source review and data-quality tables private; require authentication and the Quiver admin allowlist for all record changes. Never put a service-role key in browser code, Git, or Vercel client variables.
- Mark milestone results provisional until the club validates the corresponding rule and evidence.
