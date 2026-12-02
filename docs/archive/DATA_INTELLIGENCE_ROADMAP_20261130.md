> Archived implementation notes. These historical checked boxes are not current product completion claims. See the [current roadmap](../DATA_INTELLIGENCE_ROADMAP.md).

# Quiver Data Intelligence

30 November continuation: [private import and club lab pilot, verified baseline and remaining gates](../IMPORT_LAB_PILOT.md). The new branch is a review-only pilot. It does not activate a source importer, league policy or official award engine.

Implementation status: 28 November 2026. Built on `codex/data-intelligence-implementation-20261128`; review only, no production rollout. See [implementation, validation and remaining gates](../DATA_INTELLIGENCE_IMPLEMENTATION.md).

The roadmap update itself is already in main via PR #18. Checked items below describe branch implementation, not deployed production behaviour.

## Verified starting point

Read-only audit on 27 November 2026:

- 4,942 dashboard scorecards are already linked to both a dashboard event and member. Stored dashboard scorecards do not have missing parent relationships.
- The private data-quality queue contains 26 unmatched source scorecard issues and 817 end-review issues. These are source/review candidates, not permission to create duplicate dashboard records.
- 120 catalogue rules exist; 39 have stored evidence rows. Zero displayed members can mean a missing calculation, genuinely unearned threshold, insufficient source coverage or incomplete competition definitions.
- Future source shoots existed only in the legacy dataset. Three confirmed records have now been restored without modifying that dataset.

## Phase 1: Reconciliation

- [x] Distinguish stored parent relationships from unmatched source review issues.
- [x] Build private candidate queue from source issues and scorecard provenance.
- [x] Prefer exact canonical source event URL and member source alias matches.
- [x] Store candidate event/member, matching rationale, confidence, source fingerprint and algorithm version.
- [x] Ambiguous names, collisions and contradictory source IDs require manual review. Never generate a second member solely to make a match succeed.
- [x] Dry-run report and unique-source constraints before transactional verified writes; record before/after and permit rollback.

Acceptance: zero orphan references, zero duplicate source fingerprints, every write has source evidence and explicit verified status. Existing result and arrow values unchanged.

## Phase 2: Statistical completeness

- [x] Deduplicate member counts and calculate straightforward attendance/verified-summary thresholds at runtime.
- [x] Audit all 120 rules with implementation status, required inputs, qualifying count, source coverage and reason for zero.
- [ ] Partially implemented: reconciled ten-point precision and configuration-gated comparable-round PB/improvement calculations. Gold/X-format, complete-end/half-round, official ranking and seasonal-standing rules remain gated on validated definitions, eligibility/tie handling or complete source evidence. See the decision table in DATA_INTELLIGENCE_IMPLEMENTATION.md. No coefficients or ambiguous awards are invented.
- [x] Reconcile expanded arrows against result summaries before recomputing member/event means. Never average averages without their arrow-count denominator.
- [x] Owner confirmed QBR was a wording error for %GMB. Preserve source %GMB; do not add a second metric.
- [x] Version calculations and provide a dry-run change report before persisting derived statistics.

Acceptance: tests include M, X, blanks, partial ends, zero-score registrations, duplicate rounds and mixed divisions. No unknown arrows converted to misses.

## Phase 3: Configurable scoring and weighting

- [x] Data Mage configuration for round maximum, distance, division, class, bow type, scoring opportunities and target face.
- [x] Versioned effective dates, provenance, explanation and enabled/disabled state per configuration.
- [x] Preserve raw scores; compute separately named weighted metrics and expose their denominator/weight version.
- [x] Preview effects on representative comparable performances before activation. No invented default difficulty coefficients.

Acceptance: a disabled/missing weight never changes original scores or masquerades as a validated comparison. Editing a rule uses reviewed administrative safeguards.

## Phase 4: Classification intelligence

- [x] Standardised, versioned division-to-bow mapping with source references.
- [x] Reliable automatic assignment only where evidence is unambiguous. A round alone does not determine equipment or competition division.
- [x] Conflict queue for aliases, mixed equipment, missing age/class and conflicting source fields.
- [x] Data Mage override with reason, original values, corrected values and effective dates.

## Phase 5: Automated recalculation

- [x] Dependency queue from corrected/imported results to member/event summaries, milestones, weighted comparisons and coverage.
- [x] Idempotent jobs keyed by source version and calculation version, retry/recovery logs and dry-run mode.
- [x] Transactional publication of a complete derived version; avoid exposing half-rebuilt statistics.
- [x] Local/manual execution path while GitHub Actions minutes are unavailable.

## Phase 0: Member and scorecard data operations

These are concrete workflow requirements for the next implementation branch. Keep all writes behind the reviewed Data Mage workflow already established in the UI release.

- [x] Provide a Data Mage workspace action to delete a member. Preview the member identity and all dependent rows, require typed confirmation plus the existing two-step review, and block deletion until relationships have been reassigned or explicitly resolved. Never cascade-delete scorecards, results or events.
- [x] Surface unmatched scorecard candidates with original source links and evidence. Let a Data Mage assign the correct event, event date and member, review the proposed link set, then persist verified foreign-key relationships and source provenance transactionally. Preserve source values; prevent duplicate assignment and replay; provide rollback/audit history.
- [x] Distinguish the source `division` field from the dashboard's bow type. Display member division as **Bow Type** where it is sourced from equipment classification.
- [x] Add an audited Data Mage event workflow to assign/correct the competition division associated with each round. Preserve original round/division values, store the corrected round-to-division mapping with reason, actor, timestamp and effective date, then link results and scorecards without rewriting original score values. Do not infer a division from round alone where source rules are ambiguous.
- [x] Add membership length to the member view, calculated from first seen through last seen. Document inclusive/exclusive day or year display and handle same-day records explicitly.
- [x] Anchor the recent shooting profile's rolling 12-month window to that member's **last seen date**, not today or the global snapshot date. Label the window end date so the metrics can be interpreted.
- [x] Add an all-time comparison baseline to member/profile arrow-score comparisons. Calculate it over the selected comparable population and show it even when the selected year, class or bow type has no within-period comparison. Keep the cohort and arrow denominator explicit; don't average pre-aggregated averages.
- [x] Replace broad directory filters in member/profile comparison with an **All Members** choice and the relevant available bow-type, year and class choices. Define whether options represent the selected archer's history or all comparable members; retain the all-time baseline independently from the selected period.
- [x] Redesign the recent shooting profile cards for responsive readability. Avoid narrow cards that wrap values such as division names across many lines; use an adaptive grid, adequate minimum card width and consistent label/value hierarchy.
- [x] Improve dark-mode heading contrast (white or high-contrast theme token) and normalize Register, Sign In and Upcoming Events action buttons to consistent height, padding and alignment. Keep icon sizing, labels, focus, hover and mobile stacking consistent.

Acceptance: verified fixture tests cover ambiguous matches, date/timezone boundaries, mixed divisions, duplicate source fingerprints, zero/blank arrows, missing year/class comparables and members whose last-seen date is historical. The UI always shows provenance and review state before database writes.

No historical import, automatic match write, scoring coefficient or classification override is activated by the UI release.

## Additional dashboard and persistence work

- [x] Year plus From/To controls, explicit Custom state, all-control reset and consistent snapshot-bounded date selection.
- [x] Hover/focus/tap totals for all bar/column chart helpers; keep totals available to screen readers without a visible collapsible table below the chart.
- [x] Keep scorecard actions on member results cards only; event cards show no scorecard action, and upcoming events show no Results button. Use the Archer's Diary target mark for original source links.
- [x] Fix milestone upload identifier, immutable image paths and persisted-row verification; audit presentation changes.
- [x] Block production data writes from Vercel previews.

## Ranking and rules research

- [x] Review AA Shooting Rules Version 7.2 (July 2026), the supplied scoring guide, judge/officiating materials and checklists, athlete categorisation framework and selection document. Record the ranking distinction, rule-to-data implications and recommended club performance boards in [Archery ranking and rules review](../ARCHERY_RANKING_AND_RULES_REVIEW.md).
- [x] Keep Archery Australia rating outputs distinct from QUIVER's local statistics; do not reverse-engineer the AA formula or treat panel categorisation as a leaderboard.

## Rollout gates

- [ ] Apply the new migrations to a separate hosted review database for authenticated hosted-save testing. Local isolated migration/workflow tests are supplied and run first. Production has not been modified.
- [ ] Club validation of unresolved milestone definitions, source coverage and any future coefficients. The owner requested validated repository definitions only.
- [ ] User approval of preview and PR before merge or production rollout.
