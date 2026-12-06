# Calculation queue diagnosis, fix and operational runbook

6 December 2026, Australia/Sydney. Source baseline main `f0bafe7`; repository backend commit `be3197b` (same tree as local `d85e496`); [draft PR #61](https://github.com/Jesi-Jemison/Quiver/pull/61); production migration `20261206041206_quiver_bounded_attendance`. The migration is applied and its catalog/grants verified. No sporting publication, legacy supersession or summary overwrite was performed. The new adapter is attendance-only; this is a tested first repair, not completion of every legacy calculation.

## What failed

Two separate problems combined:

1. The legacy queue is primarily an invalidation log. Its row trigger writes one notification and increments a global source version for every source row mutation. A job is not a bounded executable unit: even the latest job invokes a full-club report. There is no calculation worker in the baseline workflows. 8,602 entries with zero attempts/errors do not mean 8,602 independent reports need to run.
2. `quiver_build_calculation_report()` calls `quiver_calculate_milestone_evidence()` first, followed by reconciliation, member/event summaries, weighted results, milestone audit and annual coverage, all inside one request. The milestone call alone exceeded a controlled 5-second SQL limit (57014). Authenticated requests have an 8-second statement timeout. Reconciliation alone took 2,744.952ms after the earlier optimisation. Optimising only reconciliation could not make the whole report fit reliably.

Only one bounded milestone reproduction was run; the full production report/publication was not repeatedly attempted. EXPLAIN without ANALYZE of the inner milestone SQL shows materialized results/events/progress/reconciled CTEs, nested loops, and three correlated aggregate subplans. Top estimated cost is 9,182.46; these costs are planner units, not milliseconds. The seasonal correlated CTE scan and per-member/event ten-count queries are credible amplifiers, but no per-node runtime is claimed because the timed-out query did not return an ANALYZE plan. The precisely observed failing operation is the milestone function, not an independently timed inner node.

## Verified queue checkpoint and overlap

| Item | 6 December production result |
| --- | ---: |
| Legacy queued | 8,602 |
| Legacy running / retrying / failed / completed / superseded | 0 / 0 / 0 / 0 / 0 |
| Recorded attempts / errors | 0 / 0 |
| Source revision | 8,601 |
| Legacy derived versions | 0 |
| New attendance runs / publications after migration | 0 / 0 |
| Distinct legacy affected JSON scopes | 5,122 |
| Repeat notifications beyond distinct scope descriptions | 3,480 |
| Concurrent report/calculator activity at diagnostic sample | 0 |

Oldest notification: 28 November 02:51:58 Sydney. Latest: 6 December 04:37:45 Sydney. This is one activity sample plus repository evidence, not a claim that no calculation was ever clicked.

| Origin | Notifications | Distinct affected descriptions | Missing event key |
| --- | ---: | ---: | ---: |
| Results | 7,973 | 4,975 | 0 |
| Ends | 510 | 33 | 510 |
| Scorecards | 74 | 73 | 0 |
| Members | 34 | 33 | 34 |
| Events | 9 | 6 | 0 |
| Milestone catalogue | 1 | 1 | 1 |
| Initial full report | 1 | 1 | 1 |

Equal affected descriptions are not proof of interchangeable required work. Old notifications omit previous scopes and end event/card context. Existing error/audit history must remain intact.

## Complete path and missing dependencies

Baseline source changes (results, ends, cards, events, members, milestones, assignments, classification/bow/scoring versions) trigger global invalidation. The separate readiness registry queues annual dependency scans and repair/development issues; completing those scans does not execute sporting metrics. The Data Mage manually generates a report, prepares an administrative change, reviews it and commits. The publish trigger locks the job and singleton revision, rebuilds the full report, inserts an immutable derived payload, completes the selected job and points `derived_active` to it.

In baseline, publication also blanket-superseded every older queued/failed job without a scope proof. That statement has been removed by this migration. Older notifications are now retained even if the legacy publisher is used. The old monolithic path still exists for compatibility and remains operationally discouraged; do not use it as a workaround for the new staged adapter.

Failure in the old publication transaction rolls back its writes and active pointer. Independent error logging exists, but `scripts/recalculate.mjs` invokes the initial dry-run before its publication try/catch, so that timeout never increments attempts. Losing the response to an expensive request also obscures whether it committed. A committed lease plus separate error request solves that boundary for the new path.

The live baseline had no calculation invalidation trigger on the actual League authority `quiver_event_source_details`, result source details, structured scorecard stages, source award evidence or calendar events. The applied migration adds those triggers. Existing original tables retain their triggers. New notifications include old/new member/event/card pointers. A record moving between parents causes a global revision invalidation, conservatively covering both old and new scopes and all dependent cohorts. Selective reverse-dependency execution/carry-forward remains future work; the adapter does not pretend to implement it.

Identical-row and updated_at-only writes now skip invalidation. Other metadata changes can still conservatively invalidate work. Source facts and scores are never overwritten by this worker.

## Implemented repair and limits

| Requirement | Implemented behaviour | Remaining boundary |
| --- | --- | --- |
| Coalescing | One run per latest global source revision + attendance rule + explicit Sydney as-of; unique member/event tasks | Full member/event attendance manifest, not minimal selective cohort recalculation |
| Job identity | Immutable run ID, source revision, rule version, cutoff, kind and scope key | Native/rating/milestone/ranking adapters not replaced |
| Claim | Transactional run lock and FOR UPDATE SKIP LOCKED; one task per claim | Claims serialised per run; throughput tuning after real API measurement |
| Lease | UUID token, claimant and 60-second expiry, committed before processing | No heartbeat required for current one-scope tasks; split oversized future tasks |
| Retry | Idempotent ready-result replay; five attempts; exponential 5*2^attempt seconds capped at 900; lease-expiry history | Exhausted tasks fail the run with failed/blocked counts; a Data Mage can reopen one task with a reason, preserving prior attempts. No silent reset. |
| Error history | Append-only-by-API attempt log; SQLSTATE/message retained privately; second failure RPC after transport cancellation | Catastrophic worker loss is represented by expired lease on next claim |
| Checkpoints | Each member/event output is a committed task result with elapsed time | No expanded ends, milestone or weighted adapter in this slice |
| Dependencies | Positive-score event deduplication, explicit cutoff, current source fence; annual eligibility explicitly uncertified | Held-event calendar completeness and declared cross-system DAG integration open |
| Review | Complete run required; review returns counts and summary differences; private task rows can be paged for evidence | Review workspace UI not integrated; real Data Mage acceptance pending |
| Publication | Current source/rule checked; full manifest required; immutable attendance publication + active pointer switched in one transaction | Private attendance publication separate from legacy public derived_summary; UI/export adapter still needed |
| Evidence | Per-result ID/date/score retained in each member/event payload plus source/rule/as-of | External source capture revision/parsing evidence remains in existing source archive |
| Visibility | Private run/task/attempt tables and status RPC; waiting/running/retrying/failed/blocked/ready/published task states, review/stale run states; legacy superseded states reported separately | No new dashboard queue panel; no automatic policy repair route yet |

The largest-member core aggregate used existing member/date indexes and took 4.284ms over 234 source rows, including finding the largest member. That is evidence for starting at one task/request; it is not a measured new authenticated RPC P95. Start at 25 tasks/worker invocation, maximum 100. Each task is a separate API request under the unchanged 8-second limit. Set an operational target below 2s P95 and split before approaching that limit.

## Supersession dry-run

6 December dry-run: **8,602 legacy candidates, 0 eligible, 0 applied**. Reason: an attendance-only run cannot cover reconciliation, milestone evidence, weighted outputs and other unique legacy requirements. Lost historical old-scope context adds uncertainty. Duplicate count is not eligibility.

No queue row was deleted, marked completed to clear it, or superseded. The preview RPC explicitly returns the retained count/reason. There is intentionally no apply endpoint for an unsupported supersession. A future apply must retain job state/error history, record replacement run/family/scope/version and before-state under a supersession batch ID, recheck coverage in the mutation transaction, and support restoration. Never supersede merely because source_version is lower.

## Member summary discrepancies

Current independent positive-score, member/event-deduplicated recomputation finds:

| Comparison with stored legacy member summaries | Count |
| --- | ---: |
| Attended count differs | 13 |
| No-show count differs under distinct member/event and positive-precedence rule | 13 |
| First attended date differs | 1 |
| Last attended date differs | 1 |
| Registration precedes first actual shoot | 14 |
| Members with no positive result | 15 |

All 13 stored attendance values are one below the recomputation. They are not explained by same-day duplicate event keys or by counting raw multi-round rows: no affected members have two event keys on the same attended date, and stored counts do not equal distinct-date counts. Positive rows use the stored Attended status. The two out-of-stored-date-range positive rows found in this cohort are on 30 June 2019; ten of the 13 affected members attended that date. These checks narrow the issue but do not prove one shared historical import cause. The old summary generation/provenance requires private source comparison before claiming a historical root cause.

The earlier 22 no-show discrepancy checkpoint used a different/older comparison and is superseded for the present defined rule by the measured 13; preserve the dated checkpoint. Native scores/marks/source facts and existing member fields are unchanged. New attendance output computes the corrected rule from current results; only a complete reviewed publication and authorised UI/export read adapter should replace visible legacy summaries. Do not call that replacement live yet.

## Operator runbook

1. Verify migration `20261206041206` / name `quiver_bounded_attendance`; do not reapply the same SQL. Confirm main/PR release state and source revision. The new tables/RPCs have no anonymous access; each writable RPC requires a live Data Mage identity.
2. Use the existing dedicated automation credentials through the normal sign-in path. Never use a service-role key in the browser, copy JWTs into reports, or forge an actor to pass the reviewed path.
3. Start/resume with `node scripts/process_calculations.mjs`, with SUPABASE_URL, SUPABASE_ANON_KEY, QUIVER_BOT_EMAIL and QUIVER_BOT_PASSWORD supplied securely. Optional QUIVER_CALC_AS_OF is a YYYY-MM-DD Sydney date (default today); QUIVER_CALC_MAX_TASKS defaults 25, bounded 1-100. QUIVER_CALC_RUN_ID resumes one exact run. The manual Actions workflow uses existing bot secrets and never publishes. It is branch code until merged; no new schedule was enabled.
4. Inspect `quiver_calculation_status(run_id)`. If stale, start a new latest-source run; retain the old run/results for audit. If waiting, check available_at and active leases. A lost worker is recovered after lease expiry and backoff. Repeated failures reach failed after five attempts; investigate the recorded SQLSTATE, input/rule/source version and elapsed time. If the run is failed and the source version is still current, a Data Mage may explicitly reopen a single failed/blocked task with `quiver_reopen_failed_calculation(run_id, task_id, reason)`. The reason and reopen event are retained; the retry budget for that task starts afresh. If the source is stale, retain the failed run and create a current-source run instead. Never reset task counts directly.
5. Once all tasks are ready, the next claim transitions the run to review. Page private task rows with a stable `(kind,scope_key)` cursor, 25 at a time, to inspect evidence. Call `quiver_review_attendance_run(run_id)` and save its private summary differences. Reconcile the 13 count/date discrepancies and no-positive fixtures against authoritative results.
6. After actual review, call `quiver_publish_attendance_run(run_id, exact_source_version, 'attendance-positive-event-v1')` through the signed-in Data Mage path within 30 minutes. It rejects incomplete/stale/null-version/unreviewed requests. Repeating a completed publish is idempotent. This writes the independent private attendance snapshot, not legacy facts and not all metric families.
7. Verify active publication, source/rule/cutoff, counts and evidence, then verify approved UI/export consumers. If the response is lost, inspect publication/run state before retrying. A failed transaction leaves the previous pointer intact.
8. For a faulty published result, stop consumers of that family and diagnose a new corrected source/rule run. Preserve immutable publication evidence. A general audited rollback-pointer RPC is still to be implemented; do not silently edit history or invoke the legacy blanket supersession path.

### Testing and release evidence

141 Node tests pass locally on the current branch. Follow-up migration `202612060002_quiver_calculation_terminal_states` changes exhausted runs from indefinite `waiting` to auditable `failed` and adds an explicit reason-required Data Mage reopen RPC. The bounded SQL regression now exercises failed-run reporting and task reopening while preserving attempt history. The updated full PostgreSQL 16 chain/regression is pending hosted CI; this environment has no local PostgreSQL client/service. Earlier evidence below records the prior chain and SQL suite results, not validation of this follow-up migration. The earlier importer E2E pass remains as recorded; a Windows fixture-parameter encoding problem was fixed by UTF-8 stdin and was not a production importer defect.

Production verified: migration recorded, new RPC anonymous EXECUTE false, authenticated EXECUTE true with Data Mage body checks, and legacy blanket supersession statement absent. Production **not** verified: actual Data Mage worker execution, reviewed sporting publication, UI/export adoption, actual Member/Organiser browser acceptance. Current production new runs/publications remain zero. See the [consolidated release ledger](RECOMMENDATIONS_IMPLEMENTATION_PLAN_20261206.md).
