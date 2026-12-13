# Quiver consolidated recommendations and implementation plan

> Current status: [13 December reconciliation](CURRENT_STATUS.md). This supersedes conflicting release, branch, queue and access statements below; dated sections remain historical evidence. PR #61 was superseded by merged #76; #75 access boundary and #82 schema are released. The private archive copy is reconciled; ingestion and calculation publication remain unfinished.

6 December 2026, Australia/Sydney. This plan supersedes conflicting older task ordering and visibility/first-seen definitions. Historical evidence remains dated. It does not convert reviewed recommendations into implemented features.

## Review pack and principal decision

- [Design/UI/mobile review](DESIGN_UI_MOBILE_REVIEW_20261206.md)
- [Infrastructure/performance review](INFRASTRUCTURE_PERFORMANCE_REVIEW_20261206.md)
- [Calculation diagnosis, repair and runbook](CALCULATION_QUEUE_REVIEW_20261206.md)
- [Preserved first data/privacy review](DATA_PRIVACY_REVIEW_20261206.md), exact source from branch `review/data-privacy-20261206`, commit `7eb2da4`
- [Full requirements](QUIVER_FULL_IMPLEMENTATION_PLAN.md) and [metric dependency architecture](METRIC_DEPENDENCY_ARCHITECTURE.md)

Prioritise the #54 privacy/read boundary and explicit #55 reporting contracts before expanding visible performance features. In parallel, finish the bounded calculation adapters and reviewed attendance adoption. The queue failed because row-level notifications had no worker and the manual whole-club milestone/report path exceeded its database timeout. Increasing the timeout or clearing old jobs would not fix that architecture.

Reviews are completed within documented evidence/access limits. Actual restricted-role journeys, real phone acceptance, full browser profiling and production calculation publication remain open acceptance tasks. The current repair is intentionally attendance-only; full calculation-queue completion remains open.

## Current verified baseline and release ledger

| Item | State / evidence |
| --- | --- |
| Reviewed main | `f0bafe7f96fb0ff37ea5ea04a846977baa3b0d69`; no open PRs at starting inspection |
| Production deployment | Main has successful Vercel status; served app.js matches baseline after newline normalisation; public routes independently inspected |
| Live source counts | 217 members / 378 events / 5,017 results / 4,976 cards / 75,108 ends |
| Actual League authority | 363 League / 15 Non League; 13 manual overrides. Older 376/2 checkpoint is historical, not current. No manual values changed here. |
| Legacy queue | 8,602 queued; 0 attempts/errors; 0 legacy publications; source revision 8,601 |
| Supersession | Dry-run 8,602 candidates, 0 eligible, 0 applied. Unique unsupported work retained. |
| Backend code | [Draft PR #61](https://github.com/Jesi-Jemison/Quiver/pull/61): leased bounded attendance tasks, errors/checkpoints, version fence, review and atomic private publication; legacy blanket supersession removed. Follow-up migration `202612060002_quiver_calculation_terminal_states` now reports exhausted runs as failed and supports an audited, reason-required Data Mage task reopen; hosted SQL validation pending. |
| Production migration | `20261206041206_quiver_bounded_attendance` applied; grants/function catalog verified. Source data unchanged. |
| UI quick wins | Repository commit `cbbb5d9` (equivalent changes to local `31fae96`, with normalised line endings): first positive attendance helper, separate registration dates, default pin off, constrained mobile auth layout |
| Merged / frontend deployed | Neither backend branch nor UI quick wins merged/deployed in this review. Production retains baseline frontend. |
| Worker/publication live | No new attendance run or sporting publication executed. No legacy summary overwrite. Manual worker workflow prepared, no schedule enabled. |
| Validation | 141 Node tests, migration chain and bounded SQL regression; eleven existing SQL suites; final intelligence regression; UTF-8 importer E2E passed. GitHub Source updater run 47607752523 passed at report/code head `6cee12f`. CSS phone acceptance remains open. |

## Six phases, ordered by release dependency

| Phase | Scope and existing tracking | Concrete next tasks | Acceptance / exit gate | Blockers / decisions |
| --- | --- | --- | --- | --- |
| 1. Privacy, access and trustworthy read contracts | #54/#55, Q21/Q24/Q25/Q26; R1-R5/R8/R9; U01-U06/U10; I02-I04 | Replace public identity/history reads with safe aggregates; basic Member directory; approved own-profile API; staff all-member sporting API; Data Mage Coverage. Migrate importer off anon source reads. Shared Sydney cutoff and positive-event first seen. Release small UI fixes after phone check. | Tables/RPCs/exports/source links tested for anon/unlinked/owner/other-owner/Organiser/Data Mage; public charts/milestones work; no historical/future period leakage. | Authorised role fixtures and real phone/email acceptance; clarify public-safe results presentation only if a more identifying design is requested. Privacy-preserving default is already specified. |
| 2. Source resilience and complete calculation publication | Q03/Q06/Q11/Q12/Q22/Q23/Q28; R6/R7; I01/I06-I09/I11 | Exercise applied attendance adapter as real Data Mage; review discrepancy evidence; publish/adopt attendance. Add bounded reconciliation/milestone/weighted adapters and declared dependencies; selective old/new cohort invalidation and revision-aware carry-forward. Persist source run/proposal/capture/checkpoint receipts. | Actual publication matches independent fixtures/SQL; failed/stale/abandoned work never leaks; unique legacy scope fully covered before reversible supersession apply. | Source/calendar evidence for certified rules; 14 award identities and six cards/18 source-missing face types remain separate manual tasks. Do not stall valid attendance on unrelated missing faces. |
| 3. Member, event and export experience | #53/#55, Q00-Q02/Q05/Q07-Q10/Q15-Q17/Q21/Q24-Q26 | Role-aware paged directory; profiles with explicit periods; annual observed tenure line; events/results/cards and safe milestones; CSV/XLSX UI with immutable revision; confirmation/resend/expired-link. | Phone/desktop/keyboard acceptance; source-to-export counts; registration vs attendance distinct; milestones distinguish pending/insufficient/unearned; held-calendar denominator explained. | SMTP/domain configuration and approved calendar completeness; membership tenure is observed unless official start is supplied. |
| 4. Ranking, comparisons and longitudinal intelligence | #58/#59, Q13/Q14/Q18-Q20/Q27/Q28 | Validate native RGB snapshots and local decay against captured source; integrate preview functions with versioned source/cohorts; frequency/consistency/improvement/outliers; independent Quiver Rating and calendar-year Shirewood Ranking; staff head-to-head. | Comparable cohorts/sample sizes; native values unchanged; ties and missing states tested; all 1/3/6/12/18/24/36/48/60-month windows; source/rule reproducibility and policy isolation. | Club selects native vs emulated promotion authority; DIV3 >40 and DIV2 >=65 advisory only; weights/eligibility/minimum samples approved before activation. |
| 5. Weather and club operations | #56/#57/#60, Q07/Q22/Q24/Q28 | Independent venue Indoor/Outdoor (historical default Outdoor with assumed provenance); verified coordinates, Sydney 08:00-11:30, season and cached historical weather. Target boss/face slots and stage-distance allocation; paid sessions/manual bank reconciliation and unique references. | DST/window aggregation/provenance/missing UV tested; indoor excluded from outdoor exposure; safe allocation conflict/override review; payment never implies attendance. | Verified venues/payee details and club safety approval; optional weather weighting disabled pending validation. Shared weather cache access must be authorised, not assumed. |
| 6. Integrated acceptance, performance and operations | All phases; #45 legacy retirement, Q22-Q28 | Actual roles and phone tests; P50/P95/bytes/request/DOM profiling at current and 10x scale; atomic multi-page export; source correction/recovery drill; rollback/restore runbooks; schedule/alert ownership; retire superseded legacy work only after unique source/PR reconciliation. | Reviewed PRs, migration provenance, main deployment, route/content parity and signed-in acceptance separately recorded; no unresolved high-severity access leak; complete publication verified. | Legacy archive recovery download/hash and unique old PR work under #45; do not delete archive/branches merely because a newer branch exists. |

## Source accuracy items (5-6 December 2026)

Tracked under Phase 2 (source resilience) with a Phase 1/6 acceptance step. Details are in HANDOVER.md.

| Item | State | Phase |
| --- | --- | --- |
| Relabel 26 "Unlabelled round" cards from their single matching result round (`202612050003`, reviewed Data Mage change, audited) | Merged; production apply pending | 2 |
| Reconciliation matches unlabelled cards to a member's single named result round (`202612050005`) | Merged; apply on request | 2 |
| Staff Refresh-now button and 10-minute poller (`202612050004`) | Applied; not yet seen as Organiser/Data Mage in a browser; no Organiser account exists | 1/6 |
| 138-arrow gap to old public figure; 26 stale unmatched-scorecard notices | Open manual data-quality tasks | 2 |

## Immediate executable sequence

1. Review the focused PR and applied-migration ledger; verify preview is read-only against production. Test the auth layout at real 320/390/430 widths before merging frontend changes.
2. Implement #54 safe public, directory, owner and staff APIs together with consumers and importer authentication; this closes the highest-impact live finding.
3. Run 25 attendance tasks using normal Data Mage sign-in, inspect measured elapsed times and status; resume the same run. Review the 13 count discrepancies and date evidence; publish attendance only, then adapt authorised UI/export reads.
4. Finish scoped reconciliation and explicit-rule milestone adapters, dependency integration and reversible supersession proof. Only then mark any legacy jobs superseded. No duplicate implementation issue is needed: use Q03/Q28 and the existing #55/#58/#59 workstreams.
5. Ship annual observed-tenure chart (#53), accessible role-specific UI and exports after first-seen/period/publication contracts are accepted.

## Preserved privacy findings mapped to work

| Original finding | Retained action | Phase / tracking | Current status |
| --- | --- | --- | --- |
| R1 Public source tables | Restrict direct sporting histories with safe public and role/owner projections | 1, #54/Q26 | Outstanding |
| R2 Home/source definer RPC exposure | Aggregate-only Home and audit every public function/link | 1, #54/I02-I03 | Outstanding; 217-member payload reverified |
| R3 Mixed visibility gates | Capability matrix; public milestones, Member directory, Mage Coverage | 1/3, #54/U02 | Outstanding |
| R4 Wrong first seen | Positive-score attendance; registration retained separately | 1/2, #55/U04 | UI helper prepared; SQL adapter migrated; no adopted publication |
| R5 Inconsistent cutoff/denominator | Shared calendar/YTD/rolling periods and verified held calendar | 1/3, #55/U06 | Outstanding beyond explicit SQL as-of |
| R6 Summary discrepancies/queue | Bound work, review differences, atomic publication | 2, Q03/Q28 | Attendance infrastructure applied; full queue and adoption incomplete |
| R7 Snapshot/mixed metrics | As-of/coverage, comparable cohorts and one publication contract | 2/3/4, #55/#58/#59 | Outstanding |
| R8 Broad admin helper/policy OR | Audit individual capabilities and inherited policies; do not redefine helper globally | 1, #54/Q26 | Outstanding |
| R9 Role acceptance gaps | Controlled actual-role allow/deny and approved-owner checks | 1/6, Q26 | Unverified actual Member/Organiser browser behaviour |

## Supersession and branch reconciliation

| Older item | Disposition / replacement |
| --- | --- |
| AGENTS.md/permissions-foundation public full-history guidance | Superseded by #54 and capability matrix. Implementation is still outstanding; documentation correction is not enforcement. |
| First seen from registration / first-to-last tenure wording | Superseded by first positive-score attended event and explicit reporting cutoff, #55. Retain registration separately. |
| Raising the whole-report timeout as primary repair | Superseded by bounded family/run path and measured request budgets, Q03/Q28. |
| Blanket older-version supersession | Removed from applied legacy publisher. Replacement is coverage-proven, auditable, reversible batch supersession; no eligible jobs today. |
| Old 8,600-job and 376 League/2 Non League checkpoints | Historical evidence only; current 8,602 and 363/15 override counts above. |
| Read-only source checker described as the only importer | Superseded by current scheduled additive importer in main; end-to-end calculation publication still incomplete. |
| Branch `review/data-privacy-20261206` | Findings copied exactly into canonical report; remediation retained as R1-R9, not silently considered implemented. |
| Branch `quiver/rgb-performance-foundation-20261206` | Preserve 42-line pure preview and tests; not integrated or live, phase 4/#58/#59. Do not merge into production calculations without parity/dependency acceptance. |
| Branch `draft/event-member-readiness` | One 86-line draft migration, explicitly untested/not applied. Evaluate against Q28 adapter requirements; not a production readiness claim. |
| Other non-main refs | Retained. Seventeen non-main refs inspected; most contain historical commits also represented through squash merges. Ahead/behind counts alone do not prove unique work is obsolete. #45 protects legacy archive/importer reconciliation. No refs deleted. |

The full original backlog Q00-Q28 remains in the roadmap. Q04's one-off duplicate login removal remains closed; reusable account deletion is not reintroduced. Target allocation, payment, weather, native RGB and longitudinal additions remain tracked under existing #53-60 rather than duplicate issues.

## Completion boundary

Completed here: evidence-led reviews, preserved privacy report, queue diagnosis, focused tested attendance infrastructure, safe source invalidation/no-op fixes, removal of unsafe legacy blanket supersession, prepared UI quick wins and six-phase plan.

Still required: finish the complete calculation family/dependency replacement, actual Data Mage execution and review/publication, adoption of corrected derived summaries, #54 enforcement, authenticated/real-phone acceptance and frontend release. These remain visible blockers, not implicit completion claims.
