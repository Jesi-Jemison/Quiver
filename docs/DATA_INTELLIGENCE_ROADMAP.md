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

No historical import, automatic match write, scoring coefficient or classification override is activated by this UI release.
