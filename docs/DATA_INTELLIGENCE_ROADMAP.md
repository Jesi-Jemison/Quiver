# Quiver Data Intelligence

Separate milestone from the UI, UX and Administration Refinement release.

## Verified starting point

Read-only audit on 27 November 2026:

- 4,942 dashboard scorecards are already linked to both a dashboard event and member. Stored dashboard scorecards do not have missing parent relationships.
- The private data-quality queue contains 26 unmatched source scorecard issues and 817 end-review issues. These are source/review candidates, not permission to create duplicate dashboard records.
- 120 catalogue rules exist; 39 have stored evidence rows. Zero displayed members can mean a missing calculation, genuinely unearned threshold, insufficient source coverage or incomplete competition definitions.
- Future source shoots existed only in the legacy dataset. Three confirmed records have now been restored without modifying that dataset.

## Phase 1: Reconciliation

- [x] Distinguish stored parent relationships from unmatched source review issues.
- [ ] Build private candidate queue from source issues and scorecard provenance.
- [ ] Prefer exact canonical source event URL and member source alias matches.
- [ ] Store candidate event/member, matching rationale, confidence, source fingerprint and algorithm version.
- [ ] Ambiguous names, collisions and contradictory source IDs require manual review. Never generate a second member solely to make a match succeed.
- [ ] Dry-run report and unique-source constraints before transactional verified writes; record before/after and permit rollback.

Acceptance: zero orphan references, zero duplicate source fingerprints, every write has source evidence and explicit verified status. Existing result and arrow values unchanged.

## Phase 2: Statistical completeness

- [x] Deduplicate member counts and calculate straightforward attendance/verified-summary thresholds at runtime.
- [ ] Audit all 120 rules with implementation status, required inputs, qualifying count, source coverage and reason for zero.
- [ ] Implement remaining precision, comparable-round PB, improvement and ranking rules against validated definitions.
- [ ] Reconcile expanded arrows against result summaries before recomputing member/event means. Never average averages without their arrow-count denominator.
- [ ] Confirm the intended QBR definition and its distinction from existing %GMB before implementing a formula.
- [ ] Version calculations and provide a dry-run change report before persisting derived statistics.

Acceptance: tests include M, X, blanks, partial ends, zero-score registrations, duplicate rounds and mixed divisions. No unknown arrows converted to misses.

## Phase 3: Configurable scoring and weighting

- [ ] Data Mage configuration for round maximum, distance, division, class, bow type, scoring opportunities and target face.
- [ ] Versioned effective dates, provenance, explanation and enabled/disabled state per configuration.
- [ ] Preserve raw scores; compute separately named weighted metrics and expose their denominator/weight version.
- [ ] Preview effects on representative comparable performances before activation. No invented default difficulty coefficients.

Acceptance: a disabled/missing weight never changes original scores or masquerades as a validated comparison. Editing a rule uses reviewed administrative safeguards.

## Phase 4: Classification intelligence

- [ ] Standardised, versioned division-to-bow mapping with source references.
- [ ] Reliable automatic assignment only where evidence is unambiguous. A round alone does not determine equipment or competition division.
- [ ] Conflict queue for aliases, mixed equipment, missing age/class and conflicting source fields.
- [ ] Data Mage override with reason, original values, corrected values and effective dates.

## Phase 5: Automated recalculation

- [ ] Dependency queue from corrected/imported results to member/event summaries, milestones, weighted comparisons and coverage.
- [ ] Idempotent jobs keyed by source version and calculation version, retry/recovery logs and dry-run mode.
- [ ] Transactional publication of a complete derived version; avoid exposing half-rebuilt statistics.
- [ ] Local/manual execution path while GitHub Actions minutes are unavailable.

## Phase 0: Member and scorecard data operations

These are concrete workflow requirements for the next implementation branch. Keep all writes behind the reviewed Data Mage workflow already established in the UI release.

- [ ] Provide a Data Mage workspace action to delete a member. Preview the member identity and all dependent rows, require typed confirmation plus the existing two-step review, and block deletion until relationships have been reassigned or explicitly resolved. Never cascade-delete scorecards, results or events.
- [ ] Surface unmatched scorecard candidates with original source links and evidence. Let a Data Mage assign the correct event, event date and member, review the proposed link set, then persist verified foreign-key relationships and source provenance transactionally. Preserve source values; prevent duplicate assignment and replay; provide rollback/audit history.
- [ ] Distinguish the source `division` field from the dashboard’s bow type. Display member division as **Bow Type** where it is sourced from equipment classification.
- [ ] Add an audited Data Mage event workflow to assign/correct the competition division associated with each round. Preserve original round/division values, store the corrected round-to-division mapping with reason, actor, timestamp and effective date, then link results and scorecards without rewriting original score values. Do not infer a division from round alone where source rules are ambiguous.
- [ ] Add membership length to the member view, calculated from first seen through last seen. Document inclusive/exclusive day or year display and handle same-day records explicitly.
- [ ] Anchor the recent shooting profile’s rolling 12-month window to that member’s **last seen date**, not today or the global snapshot date. Label the window end date so the metrics can be interpreted.
- [ ] Add an all-time comparison baseline to member/profile arrow-score comparisons. Calculate it over the selected comparable population and show it even when the selected year, class or bow type has no within-period comparison. Keep the cohort and arrow denominator explicit; don’t average pre-aggregated averages.
- [ ] Replace broad directory filters in member/profile comparison with an **All Members** choice and the relevant available bow-type, year and class choices. Define whether options represent the selected archer’s history or all comparable members; retain the all-time baseline independently from the selected period.
- [ ] Redesign the recent shooting profile cards for responsive readability. Avoid narrow cards that wrap values such as division names across many lines; use an adaptive grid, adequate minimum card width and consistent label/value hierarchy.
- [ ] Improve dark-mode heading contrast (white or high-contrast theme token) and normalize Register, Sign In and Upcoming Events action buttons to consistent height, padding and alignment. Keep icon sizing, labels, focus, hover and mobile stacking consistent.

Acceptance: verified fixture tests cover ambiguous matches, date/timezone boundaries, mixed divisions, duplicate source fingerprints, zero/blank arrows, missing year/class comparables and members whose last-seen date is historical. The UI always shows provenance and review state before database writes.

No historical import, automatic match write, scoring coefficient or classification override is activated by the UI release.
