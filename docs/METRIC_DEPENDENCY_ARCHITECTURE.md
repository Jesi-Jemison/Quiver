# Metric systems and evidence dependencies

> 6 December implementation checkpoint: [bounded attendance runbook](CALCULATION_QUEUE_REVIEW_20261206.md) and [six-phase plan](RECOMMENDATIONS_IMPLEMENTATION_PLAN_20261206.md). Migration `20261206041206` adds a private attendance family adapter with leases/checkpoints/source fence/review/atomic publication. It conservatively invalidates a full attendance manifest, not a completed selective reverse-dependency DAG. Existing readiness scans remain separate; other sporting adapters, actual publication/adoption and reversible coverage-proven supersession are outstanding. No new publication or legacy supersession has occurred.

Accepted architectural direction, 3 December 2026. This is the next implementation foundation after slices A/B, not a claim that the dependency engine is deployed.

## Five independent systems

| System | Responsibility | Independent version boundary |
| --- | --- | --- |
| Native Archer's Diary metrics | Recorded score, average, source Rating, %GMB, Classification and separately evidenced source ranks | Captured source revision and parser version; preserve original values and URLs |
| SWFA Rating | Normalised shooting performance from an approved metric and difficulty policy | Rating policy, calculation implementation and input snapshot |
| Shirewood Ranking | Annual competitive and participation points, eligibility and calendar-year standings | Ranking policy and year-specific publication/finalisation |
| Milestones | Achievements, attendance, PBs, progression and award evidence | Milestone rule version and independently published evidence |
| Data Coverage | Reliability of source facts and every dependent calculation | Dependency/check definitions, evaluation snapshot and remediation state |

Share stable archer, event, result, card, stage and arrow identities, event-time categories, provenance and corrections. Do not share one mutable weighting/configuration record across these systems. Store source values separately from derived outputs. Use explicit cross-system references only when a rule intentionally depends on another system, such as a milestone explicitly defined against SWFA Rating.

Changing annual ranking points must not change native metrics, historic SWFA Ratings or independently earned milestone evidence. A deliberate source correction or explicitly declared cross-system dependency can invalidate affected outputs, but requires its own recalculation and publication trail. Never cascade a settings edit into unrelated publications.

## Reusable dependency contract

Register every metric and milestone rule with a system, stable key, implementation version, policy version and declarative dependency set. Checks are reusable and versioned, rather than separate hardcoded logic in each badge or chart. A dependency may be a source fact, another calculation, schedule coverage, an identity mapping, a verified format or a minimum sample.

Each requirement declares:

- Scope and grain: member, event/session, result, stage, calendar year or exact rolling window; category/format boundaries.
- Required evidence and completeness test: expected versus observed records/opportunities, numeric validity, source reconciliation and consistency. Expected counts need evidence too; unknown denominators remain unknown.
- Minimum sample and lookback: enough comparable completed shoots, or a verified held-event calendar for attendance denominators.
- Freshness and version requirements: acceptable source revision and upstream published version, with stale/conflicting/retracted evidence handled explicitly.
- Blocking or advisory impact: whether computation is prohibited, provisional with explanation, or unaffected. This is policy, not an automatic all-or-nothing global coverage threshold.
- Remediation route: historical infill, source re-scrape, identity reconciliation, rule/implementation development or calculation retry.

Evaluate dependencies before calculating and again before publication. Record check results and evidence IDs with the output. A metric with adequate evidence may calculate even when an unrelated part of the archive is incomplete. A complete stored card does not prove that all club events for a year have been discovered.

## Result and display contract

Persist a nullable value plus an explicit state, evaluated scope, eligible sample/denominator, exclusions, reasons and evidence references. Distinguish at least:

| State | Meaning |
| --- | --- |
| Calculated | All blocking requirements passed; zero is a valid calculated value when supported |
| Provisional | Policy permits a result with specified non-blocking coverage limitations |
| Missing evidence | Required facts or a verified denominator are absent |
| Insufficient evidence | Facts exist but the comparable sample/opportunities do not meet the rule |
| Conflicting evidence | Source or reviewed mappings disagree and cannot safely determine an input |
| Rule pending | The definition or calculation implementation is not available |
| Recalculation pending / stale | Inputs or policy changed; a replacement version has not been published |
| Failed | Evaluation/calculation failed and has a retryable diagnostic |
| Not applicable | The rule does not apply to this scope; do not queue an impossible repair |

Use the same states and reason codes in charts, profiles, leaderboards, milestones, exports and Data Coverage. Missing/insufficient/failed values must not be coerced to zero or used as a ranking bottom place. Show the last completed version with its date and stale state when appropriate; never label it current. Retain genuinely observed zero registrations/scores independently of attendance and performance eligibility.

For every calculated output, retain input/source snapshot, source IDs, parser and calculation version, policy/rule version, exact time/window boundaries, checks, formula/components, exclusions, calculation time and publication ID. Annual results also retain the calendar-year scope and finalisation/correction history. Reproduction must use those fixed versions rather than today's live settings.

## Data Coverage and automatic remediation

Failed, incomplete or unavailable dependencies automatically create/update private Data Coverage issues and the appropriate work queue. Key each issue by dependency/check version plus affected scope and source identity; repeated reads/evaluations update one issue rather than adding duplicates. Record affected systems, metrics, members/events, first/last seen, impact, expected/observed evidence and repair route.

- Missing historical facts: create a bounded historical-infill job with exact dates/events/fields.
- Missing/changed original source: create a source capture/re-scrape job retaining the source URL and capture history.
- Ambiguous identities or categories: create a reviewed reconciliation issue; do not guess or silently attach records.
- Unsupported rules: create a calculation-development work item; repeated retries cannot solve missing code or a policy decision.
- Correctable evaluation/publication failure: queue a coalesced calculation retry with retained diagnostics.

Automatic queuing is not authorisation to bypass reviewed production writes or invent source values. Workers retain existing review, role and publication controls. Include retry/backoff, attempt caps and terminal/manual-review states; source discovery failures must not become completed empty imports. Issue details containing private source evidence remain staff-only; public metric explanations expose safe reason summaries.

When verified facts or policies change, traverse reverse dependencies and invalidate only affected scopes/systems. Deduplicate/coalesce jobs, supersede obsolete source versions, order upstream work before dependent calculations and reject stale publication. Dependency graphs must be acyclic with explicit cycle validation. Resolve coverage issues only after the check passes; successful scraping alone does not certify that a new metric is published.

Keep publications independently versioned per system/scope. Publish internally consistent snapshots atomically after checking the expected source/policy revision. Milestone evidence and earned dates remain versioned: source corrections may legitimately produce a reviewed replacement/retraction, but unrelated ranking edits must not rewrite them.

## Next delivery gates

1. Add the registry, reusable checks, result-state/provenance schema and reverse-dependency model before new rank/PB/streak calculations.
2. Implement deduplicated Coverage issues and routed jobs, including development/manual-review destinations, then integrate with the existing reviewed source updater and calculation queue.
3. Integrate one event-performance metric and one calendar-based attendance rule end to end before extending to every milestone and rolling window.
4. Give Shirewood Ranking its own settings, annual publications and navigation; keep SWFA Rating controls dedicated to performance normalisation.
5. Require each subsequent calculator to declare dependencies and emit the same explained result contract; make export/UI adapters use it consistently.

Acceptance tests must prove: a ranking-policy edit leaves native values, rating snapshots and unrelated milestone evidence unchanged; missing target size blocks only dependent difficulty factors; missing calendar events blocks annual attendance certification; insufficient rolling history displays no invented zero; repeated failures create one repair job; backfill repairs and re-evaluates affected outputs; stale jobs cannot publish; fixed snapshots reproduce the same values; private evidence does not leak. Include both valid calculated zero and missing-value fixtures.

## Implemented first adapter

`scripts/metric-dependencies.mjs` supplies pure declared-check evaluation and cycle/invalidation tests. `202612030002_quiver_metric_dependencies.sql` persists code-owned annual source-readiness checks and issues with role-gated RPCs, an independent evidence revision and coalesced scan/repair queues. `coverage-dependencies.js` presents those checks within Data Coverage. `scripts/check_metric_dependencies.mjs` drains up to three pending annual scans with a real Data Mage token.

The database adapter evaluates authoritative source counts rather than trusting browser-supplied facts. Its registry is deployed through migrations. It exposes readiness, not an SWFA Rating or earned achievement. Generic definition/policy publication, arbitrary event/member/window adapters, repair execution, full calculator integration and calculation publications are not yet implemented. Development/calendar checks remain explicitly blocked until those components are built and validated. Stage-presence coverage is not full card or archive completeness.
