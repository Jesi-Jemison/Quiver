# Data intelligence implementation

> Current status: the [5 December status](CURRENT_STATUS_20261204.md), [roadmap](DATA_INTELLIGENCE_ROADMAP.md), and [full implementation plan](QUIVER_FULL_IMPLEMENTATION_PLAN.md) supersede historical rollout/completion claims below. PR #48's reconciliation optimization is merged and applied to production, but the authenticated dry-run still times out; calculation publication remains open.

Implemented in PR #19 and deployed to production on 28 November 2026 (Sydney time). The four schema migrations below are recorded in the Quiver Supabase production history. No scorecard import, source assignment, coefficient or derived-value publication was run against production.

## Reviewable behaviour

- Dashboard Year sets 1 January through 31 December. Editing either date selects Custom. All years clears both date bounds. Reset restores all years, no date bounds, all classes, all bow types and all genders. Calculations stop at the imported snapshot date even when the selected calendar year extends further. Counts and arrow histograms share these effective filters.
- All bar/column charts expose category and total on hover, keyboard focus, Enter/Space and tap. Escape dismisses the tooltip. A focusable disclosure provides an ordinary totals table without hover. M is included in zero; X is included in ten; their individual totals remain visible. Unknowns and blanks are excluded.
- Membership length is the number of inclusive calendar days between first and last recorded appearance, including registrations. Same-day history displays `1 day (same day)`. It does not claim continuous paid membership. The recent shooting window uses the member's last seen date and the corresponding date one year earlier, clamping 29 February to 28 February when necessary. Bow frequency uses attended records only.
- Profile comparison defaults to All Members. Year, class and Bow Type options come from full club history. The all-time baseline retains the selected class/bow cohort and ignores Year. It reports members, points and verified-arrow denominator. Same-event lines also require the same round, class and Bow Type. Source averages without counts are not averaged.
- Recent-profile cards have comfortable minimum widths and adapt to one column. Dark headings use high-contrast text. Register, Sign In and Upcoming Events use matching button boxes with separate icons and text. Original supplied graphics remain in Git.
- Milestone upload reads the correct `data-milestone-upload` attribute, gives every upload an immutable object path, and requires a returned saved row. An HTTP success with zero updated rows is a failed save. Choosing existing artwork receives the same persisted-row check. Artwork/display writes have an audit trigger.

## Data Mage workflows

**Data Mage > Open data intelligence** provides unmatched sources, competition Division versions, source-to-Bow Type mappings, scoring configuration, milestone audit, reconciliation, dry runs, publication and match history.

Source candidates use the original issue, original source URLs, captured checksums, canonical source identity, event source IDs and unique original member aliases. Collisions, missing IDs, different dates and existing scorecards require deliberate review. Candidate proposals and evidence are retained in the existing change-request record before commit. Assignments contain verified foreign keys, reason, actor, time, source fingerprint and algorithm version. Corrections require the expected current version. Rollback removes the active source relationship while retaining its audit history. These operations never manufacture members, events, score values or expanded arrows. A verified unmatched source is shown separately in event/member views until arrow expansion exists.

Member deletion uses the existing prepare/review/exact-typed-confirmation workflow. The review includes member identity, every dependent relationship/count and paginated inspection of all dependent records. Any remaining dependency blocks commit. Direct REST deletion remains blocked. No cascade is added.

The source `division` equipment field remains unchanged. Member-facing labels use **Bow Type**. Competition **Division** is a separate audited event/round mapping with original source values, effective dates, reason and provenance. Effective successors retain earlier history; a disabled successor reverses the assignment from its effective date. Source alias mappings are also versioned. Round names alone never select equipment or competition Division.

Every scoring version has round, distance, competition Division, class, Bow Type, arrow opportunities and target face dimensions. Coefficients have no default. Weights require complete matching dimensions, source reference, effective dates and enabled state. Representative previews use real reconciled performances. Weighted points, raw points, coefficient, denominator and version remain separate. Configurations are immutable; corrections/disable operations create reviewed successor versions.

## Reconciliation and recalculation

`20261127155158_202611280001_quiver_data_intelligence.sql` adds private source assignments/change history, classification/Bow Type/scoring versions, dependency inspection and queues. It narrows consequential direct writes while preserving public reads. Only presentation columns in the milestone catalogue retain direct Data Mage updates.

`20261127155225_202611280002_quiver_recalculation.sql` adds database-generated reconciliation, milestone evidence, reports and complete derived-version publication. PR #48 later optimized `quiver_reconciliation_rows()` in migration `20261204142129_optimize_quiver_reconciliation_rows`; the direct production read completes with equivalent output, while the full Data Mage dry-run still exceeds the 8-second authenticated statement timeout. The unresolved work is bounded report orchestration and metric execution, not a claim that derived calculations were published. Source triggers enqueue work by source version and calculation version. Old queued work can be superseded. Publication verifies the exact source version, locks its job, uses the existing reviewed command flow and publishes a complete payload atomically. Replays fail. Failed attempts can be logged and safely retried. Raw scores and source fields remain unchanged. Public projections omit private issue notes, matching evidence and actors. Only a current published version can augment displayed summaries.

Expanded arrows must agree with both verified result denominators/points and official result totals before changed arrow means or weights are published. M=0, X=10, blanks/unknowns are not misses. Unverified ends, ambiguous duplicate rounds, mixed bow types, missing summaries and differences in expansion coverage remain review cases. Zero-score registrations do not contribute shooting averages. No mean is computed by averaging pre-aggregated means.

For manual execution while Actions is unavailable:

```powershell
node scripts/recalculate.mjs
node scripts/recalculate.mjs --publish
```

Use locally supplied `SUPABASE_URL`, public `SUPABASE_ANON_KEY` and a signed-in Data Mage's `QUIVER_MAGE_ACCESS_TOKEN`. Tokens are never printed. Dry-run is the default and saves an ignored local report. Publication additionally requires review acknowledgement and the exact server-issued confirmation phrase. No service-role credential is required.

## Validated definitions and deliberate gates

The owner confirmed on 28 November 2026 that **QBR was a wording error for %GMB**. No separate QBR calculation exists. Existing source %GMB is retained without inventing a formula.

The complete catalogue audit reports implementation, required inputs, distinct qualifying members, source coverage and a reason for zero. Attendance, year/month participation, recorded-arrow/end thresholds and unambiguous ten-point thresholds use repository definitions. Precision thresholds require reconciled expanded marks. Comparable-round PB and improvement logic additionally requires approved complete-format configuration. Definitions/evidence remain provisional until club validation.

Pending calculations have explicit reasons rather than fabricated awards:

| Rules/input | Missing decision or evidence |
| --- | --- |
| Gold-zone and X-scored-format rules | Validated face/format definitions, scoring zones and complete source expansion |
| Perfect/complete end or half-round rules | Defined end/half formats and expected arrow opportunities |
| Official ranking, percentiles, seasonal standings and records | Approved eligibility, comparable cohorts, tie handling and authoritative standings |
| Scheduled-shoot perfection and qualifying-week streaks | Complete schedule, cancellations and eligibility verification |
| Difficulty coefficients | Club-approved coefficients with provenance; no version is seeded or enabled |
| Source expansion gaps | A verified source link establishes its parents; a separate import must supply the original arrows |

Existing recorded evidence is retained. The private audit distinguishes missing implementations, conditional calculations, missing coverage and unmet thresholds. This release does not promote ambiguous evidence into validated club awards.

## Validation and production status

- 42 Node regression tests passed before deployment, covering filters, denominators, date boundaries, historical windows, reconciliation, duplicate sources, classification versions, scoring, tooltips, milestone uploads, zero-row save failures and preview isolation through the real configuration loader.
- Browser review verified calendar-year selection, Custom state after date edits, keyboard/tap tooltip access and the non-hover totals table at desktop and 390-pixel mobile widths. The review found and corrected dark KPI contrast and totals-table overflow. Public reads put the publishable key in `apikey`; only a signed-in user's JWT is sent as a bearer token.
- All historical migrations and both new migrations are exercised on a disposable local PostgreSQL 18 database with synthetic Supabase auth/storage contracts. The new security/workflow regression and the original reviewed-admin regression use rolled-back synthetic fixtures. No production test writes are made.
- Run `node --test tests/*.test.mjs` and `node --check app.js`. No package installation/build pipeline is required by this static app.
- `tests/sql/run-local.ps1` supports an ordinary isolated test server. `tests/sql/run-standalone.ps1 -Cluster <disposable-cluster> -ApplyMigrations` supports environments where loopback sockets are unavailable. Initialize an empty cluster before applying the chain. Test bootstrap scripts must never run on a hosted database.
- Vercel preview deployments block data writes when configured with production Supabase. To exercise saves in a hosted preview, configure a separate test Supabase project, apply the migration chain there, and explicitly set `QUIVER_ALLOW_PREVIEW_WRITES=true`. The production project's URL is explicitly rejected for that opt-in. No new billed Supabase branch is provisioned automatically.
- The production database does not yet have the new RPCs. Public filter/chart/profile changes remain compatible. The private workspace explains that the review database needs the new migrations; it does not fall back to unsafe writes.

The feature branch and draft PR are for review only. Production remains unchanged until approval.


### Production migration verification

Production history records these migrations, in order: `20261127155158` (data intelligence), `20261127155225` (recalculation), `20261127155644` (explicit anonymous-role revocations), and `20261127155804` (trigger-only function grants). All nine new private tables have RLS enabled. The private Data Mage RPCs require authentication and perform a server-side Data Mage role check; anonymous execution is revoked. Trigger functions are not callable through the API by anon or authenticated roles. Public summary/classification/source-link projections remain intentionally callable.

The migrations create one initial queued recalculation job. Production currently has no source assignments or derived calculation publication from this release. Reconciliation, import, and publication remain deliberate reviewed Data Mage actions; migration application alone does not rewrite scores or launch a backfill.
