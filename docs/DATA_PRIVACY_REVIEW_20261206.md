# Data and privacy review - 6 December 2026

Status: review complete; remediation outstanding. This is the first targeted review agreed in chat (attendance, reporting periods, access and publication), not completion of the separate visual/UI or infrastructure/performance reviews.

## Evidence and boundaries

- Source reviewed: main `f0bafe7f96fb0ff37ea5ea04a846977baa3b0d69`, freshly cloned on 6 December.
- Requirements: REVIEW_SCOPE_20261206.md and issues #53-60. The 6 December access policy supersedes conflicting older guidance, including AGENTS.md's public snapshot instruction and permissions-foundation.md.
- Live Quiver database: read-only catalog/policy/function inspection, aggregate attendance comparisons and a read-only transaction under `anon`, followed by rollback. No names, identities, captures or credentials are included here.
- No production changes or migrations applied. No authenticated Member/Organiser browser acceptance, mobile visual review, latency benchmark or new timeout reproduction was performed. The code checkout is not proof of production JavaScript deployment parity.

## Findings, in implementation order

| ID | Priority | Evidence | Required change |
| --- | --- | --- | --- |
| R1 | High | Live anonymous role can read 217 members, 5,017 results and 4,976 scorecards. Public SELECT policies remain on these tables and ends. | Implement #54 backend restrictions and public aggregate/de-identified projections. Include direct REST reads, scoped queries, exports and source links. Navigation hiding does not secure these rows. |
| R2 | High | Live `quiver_home_dashboard()` is callable anonymously and returns 217 identifiable member summaries. `quiver_public_source_facts` is SECURITY DEFINER with anonymous EXECUTE and arbitrary member/event scope; `quiver_public_source_links` similarly returns identities/source URLs without a role gate. | Replace the landing-page member payload with aggregate results; audit all public RPCs and links for reconstruction of restricted histories. Revoking table reads alone is insufficient for definer RPCs. Preserve aggregate public charts through explicit safe projections. |
| R3 | High | `app.js:1306` and `1480` apply the same staff gate to Members, Milestones and Coverage. Latest policy allows signed-in members a basic directory, public milestones, and only Data Mages Data Coverage. Live coverage has an anonymous true SELECT policy. | Use a capability matrix in UI and backend. Split directory from performance details. Gate coverage to Data Mage; allow public milestone browsing and Organiser milestone configuration. Catalogue editing UI currently checks Data Mage at lines 1044-1083. Review corresponding RPC policies too. |
| R4 | High | `memberInsights`, `app.js:183-216`, sets first/last seen from all dated result rows before filtering positive scores. Fourteen members have a registration earlier than their first positive score. | Derive first actual attendance from positive-score records; retain separate registration dates. Label observed tenure rather than official membership. Members with no positive record have unknown attendance start, not zero tenure. |
| R5 | High | Same function's opportunity denominator stops at last seen, and recent shooting window ends at each member's last recorded row. Profile tenure uses first-to-last seen (`app.js:624`). | Supply an explicit reporting cutoff shared by comparisons. Implement calendar-year/YTD and trailing 12 months as separate period types, inclusive boundaries documented, Sydney dates, no future leakage. Count eligible held events from first positive shoot through period cutoff, subject to calendar completeness; do not stop eligibility at the last appearance. |
| R6 | High | Live recomputation finds 13 lifetime attended-count mismatches, one first-attendance mismatch and one last-attendance mismatch against stored member summaries. Fifteen of 217 members have no positive result. Zero derived versions; 8,602 queued recalculation jobs. | Trace discrepancies privately by stable member/event IDs before changing summaries. Implement bounded metric-family work and stale-source detection, review differences and publish one atomic version. Historical timeout is documented in HANDOVER; not rerun here. |
| R7 | Medium | Live dashboard definition anchors trends to workbook snapshot metadata. UI mixes recomputed distinct attendance with legacy averages/accuracy; profile trend combines raw totals across shoots. | Display source coverage and as-of dates; use period-aware, versioned summaries consistently. Compare compatible round/distance/bow cohorts or validated ratings, with counts and missing-data status. Raw totals across different rounds are not a reliable improvement measure. |
| R8 | Medium | `quiver_is_admin()` means Organiser-or-higher. Older quality/source policies use that function, although the new policy reserves database/coverage administration to Data Mage. | Audit each inherited admin policy/RPC for intended capability; do not globally redefine the helper and accidentally block legitimate Organiser actions. PostgreSQL permissive policies combine with OR: a false policy does not cancel an existing permissive ALL policy. Review grants and function body checks together. |
| R9 | Medium | Live role table contains two active Data Mages, with no Member or Organiser rows. Staff export denies anonymous EXECUTE and its live body explicitly requires authenticated Organiser-or-higher. | Preserve that export gate; verify actual Member/Organiser/claimed-owner sessions with controlled fixtures. Current catalog evidence does not establish all role flows work. |

## What already supports the intended model

- `memberInsights` deduplicates attended events and gives a positive score precedence over zero rows at the same event; preserve this behavior.
- Native scores and source facts are separate from local rating/ranking configuration. Continue preserving provenance and stable result/stage identity.
- Staff export uses 250-row pages, stable ordering, a role check and revoked anonymous execution. Broader public table access currently defeats the privacy goal despite that export restriction.
- Live profiles have owner/Data Mage policies. Check approved claim ownership throughout the new self-profile API rather than accepting a client-supplied member number.

## Target capability matrix

| Capability | Public | Member | Organiser | Data Mage |
| --- | --- | --- | --- | --- |
| Aggregate Overview, calendar, safe results summaries, milestone catalogue | Yes | Yes | Yes | Yes |
| Basic directory without full performance/contact information | No | Yes | Yes | Yes |
| Own full profile after approved identity link | No | Own | Own | Own |
| All-member performance, head-to-head, bulk sporting exports | No | No | Yes | Yes |
| League control, milestone configuration | No | No | Yes | Yes |
| Coverage, private source review and database administration | No | No | No | Yes |

Implement Data Mage inheritance. Split export kinds where their underlying data belongs only to Data Mage. Public results must use the #54 privacy-preserving interpretation so iterative event requests cannot rebuild a restricted personal history.

## Period and metric contract

1. Attendance: one member/event once when at least one valid recorded score is greater than zero. Registration remains separate. Blank/unknown marks are not misses; M=0 and X=10 with mark retained.
2. First attendance: minimum positive-score event date. Keep registration date and official membership date separate. Annual observed mean tenure uses members active in that year, first attendance to that year's cutoff, not current tenure projected backward.
3. Reporting period: explicit start/end/as-of, Sydney calendar dates; current year YTD, completed historical years to 31 December, trailing calendar 12 months with a documented boundary convention. Historical calculations exclude future records and future events.
4. Opportunity denominator: distinct eligible held events within the period after first actual attendance. Display incomplete-calendar status. Keep five-League marker, 50% record eligibility, and registration no-show rate as separate rules.
5. Performance: native rating/%GMB/classification immutable; Quiver Rating and Shirewood Ranking independently versioned. Frequency, consistency, improvement and outliers require comparable cohorts and sample counts. No automatic division promotion; rating authority for >40 / >=65 still needs club confirmation.
6. Weather: environment independent of round name; historical Outdoor default carries assumed provenance. Exclude indoor events from outdoor exposure analysis by default. No weather contribution to published ratings before validation. Build weather enrichment after event/period contracts; no backfill was performed in this review.

## Next implementation slices and acceptance

1. **Privacy boundary (#54):** safe public Overview/results projections; approved owner and staff access; update UI capabilities and conflicting docs in the same release. Verify anonymous direct tables/RPCs/links, unlinked Member, linked owner requesting another member, Organiser and Data Mage. Verify public charts still render and public milestone browsing works. Do not revoke tables without migrating their consumers.
2. **Period and attendance contract (#55):** centralize first positive attendance, stable event deduplication and explicit reporting periods. Verify registration-before-attendance, no-positive members, mixed zero/positive event rows, leap years, year boundaries, future events, historical cutoffs and missing calendars.
3. **Bounded publication (Q28/Q03):** trace 13 summary differences and date differences, bound each stage, reject stale source versions, make retries idempotent, and publish atomically after reviewed evidence. Verify failure leaves the prior publication intact.
4. **First visible metric (#53):** annual observed mean tenure line with member counts, coverage note and compatible filters. Verify each historical point against independent aggregates. This is a small UI feature after slice 2, not a safe chart-only change today.

Easy wins now: reconcile contradictory documentation, add explicit as-of/observed-tenure labels with the shared calculation fix, and preserve the correct existing event deduplication behavior. The annual tenure chart should follow the first-attendance fix. Continue visual/mobile and infrastructure reviews separately; this report does not mark those complete.

