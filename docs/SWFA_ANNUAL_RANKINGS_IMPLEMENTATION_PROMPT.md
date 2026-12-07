IMPLEMENT SWFA METRICS, MILESTONE POINTS AND CALENDAR-YEAR AWARDS

Work in the current Jesi-Jemison/Quiver repository:
https://github.com/Jesi-Jemison/Quiver
Current intended production home: https://swfa.jesicat.online

This is an implementation job, not another research report or a prompt-writing task. Recover the current project, implement the supported work, run meaningful checks, maintain the roadmap and produce a working branch/preview. Continue through independent work when one item is blocked. Build real calculators, evidence records, UI and publication workflows, rather than disconnected mockups.

Do not change official Archery Australia rules, Archer's Diary source records or imported native scores/ratings/classifications. The new outputs are supplementary SWFA/Quiver club metrics and club annual awards. Do not activate a new policy against published club standings or award real members new points until its concrete preview, historical effects and publication policy have been reviewed. This review boundary does not stop implementation, tests, private drafts, migrations prepared for review, or read-only historical calculations. Do not request approval again for already-authorised routine work.

1. RECOVER THE CURRENT PROJECT

Read AGENTS.md and current docs/HANDOVER.md, docs/DATA_INTELLIGENCE_ROADMAP.md, docs/CURRENT_STATUS_20261204.md, docs/QUIVER_FULL_IMPLEMENTATION_PLAN.md, docs/METRIC_DEPENDENCY_ARCHITECTURE.md, docs/SWFA_RATING.md, docs/CLUB_SCORING_PREVIEW.md and docs/QUIVER_RATING_PARITY_WORK_PROMPT.md. Review current relevant issues/PRs, including #58 and the work formerly tracked in draft PR #61 if they still exist. Do not assume their status is unchanged. Reuse compatible completed work and avoid duplicating active branches.

The previous inspection used main SHA 62210f512f5c812e9c3aedac86ce4f387241698b; this is a historical checkpoint, not permission to reset main. Create a fresh branch from current main, preserve other work and inspect the actual database/deployment/schema before making implementation claims. Never recreate or use the retired swfa-club-dashboard predecessor.

Read the supplied design documents:
- SWFA_Metrics_and_Milestone_Plan.pdf or .md:
  https://chatgpt.com/library?file_id=libfile_1578d74f5aa48191abb7c7d26ebf845e&account_id=ecf0f577-a3b5-415c-8858-f22b48f06159
- SWFA_Milestone_Points_Mapping.csv:
  https://chatgpt.com/library?file_id=libfile_9813b3f64960819198c191a85cf37458&account_id=ecf0f577-a3b5-415c-8858-f22b48f06159
- Archery_Rating_Review.pdf:
  https://chatgpt.com/library?file_id=libfile_218f63a497688191b4f0f10e98fa7ef0&account_id=ecf0f577-a3b5-415c-8858-f22b48f06159

These links identify existing saved files, not public downloads. Use attached copies or authorised file access. If one is unavailable, record that specifically and continue with the detailed requirements below and the repository. The CSV contains 120 legacy definitions plus five proposed additions, all inactive candidates. This prompt adds the requested annual-award and continuous competition-points design; it supersedes earlier draft suggestions only where explicitly stated.

2. KEEP THE MEASURES DISTINCT

Preserve independent versions and responsibilities for:
- Native Archer's Diary metrics and official rankings.
- SWFA Rating / current scoring form, with no direct attendance points.
- Annual Shirewood Ranking: calendar-year club competition and optional participation/progress components.
- Milestone evidence, lifetime XP and seasonal achievement points.
- Data Coverage and dependency readiness.

Show both an event placing/title (such as First) and a continuous competition-points value. First must not automatically pay a fixed large winner's bonus. Close performances should produce close competition points. A singleton must never receive a full competitive-win reward just because nobody else entered that subgroup.

3. COMPARABLE RESULTS AND SOURCE QUALITY

Use stable member/event/result identities and event-time age/class, gender category, equipment bow type and club competition division. Preserve exact discipline, round, distance sequence, target-face diameter/layout, scoring convention and arrow count. Resolve mixed-stage cards without treating them as one arbitrary distance/face.

Initially compare the same equipment and exact supported physical format. Combine formats only through a separately validated conversion. Neither percentage of maximum nor %GMB alone establishes cross-format or cross-category ability equivalence. Do not invent age/gender/distance multipliers or merge official competition categories to make larger samples.

Use actual shooting points, not handicap-adjusted totals. Complete result totals may support score-based form; precision/arrow milestones require their own reconciled arrow evidence. Unknown, partial, missing or invalid data is not a zero or a miss. Keep source/native values intact.

Respect current Quiver attendance semantics: positive result attended, zero-result registration/no-show, no result row means no recorded registration. Add no new DNF/attendance interpretation without a reviewed source mapping. Deduplicate reimports, composite/card components and repeated flights. Lifetime attendance counts distinct member/event pairs as required; current form uses one observation per comparable local day. For annual scoring prevent one person multiplying points through several flights/categories on the same day. A reviewed primary competition entry must be chosen before seeing scores when multiple entries exist; until resolved, mark that entry for review rather than selecting the best after the event.

4. BUILD THE PERFORMANCE, CONSISTENCY AND PROGRESS METRICS

Implement the prior specification, with exact inputs, units, sample, exclusions and explanation:
- Current form: latest eight comparable shooting days within 365 days, 90-day weighting half-life. All eligible days in that sequence count, not just the best eight. Establish at three days spanning >=28 days and effective sample >=2; otherwise provisional. Preserve dated history and explicit stale status.
- Consistency: weighted observed SD, sample counts, min/max and chart. Add the proposed weighted trend fit and typical absolute distance from trend as a clearly labelled experimental diagnostic. Require six days over >=56 days and effective sample >=4 for consistency-award consideration. Smooth improvement must not automatically be called poor consistency. Retain outliers and show the limitations of fitting a line.
- Progress: previous-comparable-shoot change, strict new PB, and sustained block-versus-block change are distinct. Preserve 3/6/12/18/24 calendar-month windows, with earlier requested secondary windows retained. Use disjoint Sydney calendar windows, no future results and sufficient comparable data. Show percentage-point gains separately from relative percentage growth.
- Sustained progress: candidate four days in each block, a declared meaningful-change threshold and later confirming results against a frozen baseline. Validate uncertainty before claiming statistical certainty; permit reviewed provisional evidence rather than inventing confidence.

Preserve the existing division-move-up recommendation rule and native Rating authority until separately authorised changes pass parity/review. An experimental rating must not silently change division recommendations.

5. DESIGN CONTINUOUS EVENT COMPETITION POINTS

Implement and compare at least three policies in a private simulator: existing fixed placing points as a baseline; within-event standardized points with strict small-sample safeguards; and historically regularised standardized points. Recommend a tested policy with an explanation of winners, close finishes and subgroup-size effects.

Do NOT simply use z=(score-event_mean)/event_SD and ship it. A singleton has no usable competitive spread, two close scores can still produce standardized extremes, near-zero SD magnifies tiny gaps, and one outlier can change everyone's scale. A group of two must not earn the same strong winner's bonus for a one-point lead as for a large lead merely because its SD rescales the gap.

Candidate policy to implement for evaluation (not a pre-approved official formula):

For a supported category/format event cohort of n distinct eligible archers:
  mu_event = mean(eligible actual performance values)
  SS_event = sum((x_j-mu_event)^2)
  s0 = frozen historical comparison-spread estimate in the same units
  nu = prior degrees of freedom, candidate 12; test alternatives
  scale = sqrt((nu*s0^2 + SS_event)/(nu+n-1))
  scale = max(scale, validated_stratum_floor)
  z_i = (x_i-mu_event)/scale
  positive_z = min(3, max(0,z_i))
  field_factor = (n-1)/(n+3)
  competitive_bonus_i = 10 * field_factor * positive_z/(1+positive_z)

This is a bounded monotone policy curve in standardized performance differences, not a p-value, a significance test or a probability of winning. The cap at z=3 bounds the candidate bonus below 10; the value 10 is a scale ceiling, not an achievable guaranteed prize. Compare with other curve shapes and no/capped field factor. Store constants, exact formula and units in versioned policy. Do not hide tuning decisions.

Singleton rule: no contested-win bonus; competitive_bonus=0 with explicit reason Uncontested. Display “1st of 1 — uncontested” or an equally clear title, not “won against competitors.” Preserve personal form, PB, improvement and participation opportunities where their own evidence is sufficient. A solo excellent score may be recognised against a legitimate historical benchmark in a separate achievement, but never described as defeating opponents. Do not count singleton firsts toward contested-win milestones by default; explicitly reconcile the legacy rules.

Tied cohort: identical scores receive identical points. If every score is identical, there is no above-mean bonus. Missing historical scale for n>=2 means points unavailable/provisional, not a fabricated zero or an invented reference spread. A real calculated zero and missing evidence must remain distinct in season totals.

Historical scale rules:
- Use only evidence available before the event, from a frozen versioned reference window, initially 24 calendar months. No future leakage or tuning using that same event.
- Start by evaluating pooled within-event, between-archer residual spread over earlier comparable events. Do not confuse this with within-archer consistency or variance of arrows within one card. Publish the exact estimator and sampling grain.
- Candidate readiness target: >=12 distinct archers across >=6 earlier event-days and >=60 valid comparable observations. These are proposed targets to test; never present them as a proven sufficiency rule.
- Limit domination by frequent archers; compare capped/weighted contributions and disclose them. Older events/settings require correct effective-dated format and category treatment.
- Derive a positive variance floor from a documented development/reference dataset. Do not choose a tiny arbitrary epsilon or silently infer missing target faces.
- If sparse categories require borrowing a variance estimate, test and document a narrow compatible-format/equipment model. Borrowing a spread estimate is not permission to merge award categories, assume equal category means or rank unlike formats together. Leave unsupported cells unscored with a repair/review path.

The field_factor intentionally discounts sparse opposition but also favours larger fields. Test and explain that trade-off. Compare alternative minimum-field gates and regularisation strengths; report effects on small divisions, age/gender groups and event access. A club-relative event mean rewards performance relative to the people who happened to attend; it cannot by itself measure strength against a fixed national standard. Include a fixed historical-mean comparator in the simulator to show whether weak-field selection changes winners. Keep any benchmark-only metric distinct from event placing points.

Avoid awarding multiple difficulty corrections: if a base result rating already adjusts the round, do not multiply it again for that distance/face without evidence.

Hypothetical arithmetic fixtures for the candidate curve, assuming a valid frozen historical scale s0=20 score points, nu=12, and a variance floor that does not bind:
- Solo score 600: contested competition bonus 0.0000; uncontested title only.
- Two scores 600/599: competition bonuses 0.0507/0.0000.
- Two scores 600/550: competition bonuses 1.0736/0.0000.
- Four scores 600/599/580/560: competition bonuses 1.8656/1.7945/0.0000/0.0000.
- Four identical scores 600/600/600/600: all above-mean bonuses 0.0000.
These values were calculated for the formula as written, not measured from SWFA results. They demonstrate smooth margins and sparse-field discounts, not validated fairness or an approved point scale. Zero above-mean bonus does not erase attendance, personal achievements or the recorded score. Require fixtures to match before changing policy parameters; new parameters require new reference expectations.

6. CALENDAR-YEAR SEASONS AND ANNUAL AWARDS

Implement a season registry using Australia/Sydney, 1 January inclusive to 1 January of the following year exclusive. The UI can say 1 Jan-31 Dec. Calendar year is the default award season; rolling windows remain performance-analysis views. No accidental UTC boundary or fixed-365-day replacement for calendar years.

Provide year selector, current provisional standings, prior-year archives, eligibility status, contributing results, exclusions, points breakdown and a season-finalisation workflow. Past seasons require frozen source/policy versions and an audited reopen/correction path. Do not auto-finalise or issue official club awards from incomplete evidence.

Build these annual award categories with separate rules:
- Shirewood annual club champion and joint podium positions: based on the reviewed annual club-points policy.
- Annual shooting-points leader: competition component alone, distinctly named.
- Sustained improvement award: enough disjoint comparable early/late or fixed calendar blocks, with meaningful-change and uncertainty safeguards; not the largest lucky one-shoot jump.
- Repeatability award: enough same-format evidence, with form context; never a universal cross-bow SD championship. Use meaningful strata or personal consistency achievements where a fair inter-archer comparison is unsupported.
- Milestone/progression awards: lifetime XP and earned-this-year achievement tracks visibly separate.
- Participation awards, including the requested annual attendance milestone, only with a verified eligible held-event calendar.

Candidate annual combined-points policy for a reviewable preview:
  competition = sum(best 12 eligible competitive day bonuses within year)
  involvement = min(24, 2*distinct eligible participation days within year)
  progress = 0.12*min(100, approved annual Progress-track points)
  repeatability = 0.12*min(100, approved annual Repeatability-track points)
  proposed_annual_club_total = competition+involvement+progress+repeatability

This is a supplementary club-engagement competition, not an absolute ability rating. The coefficients/best-12 cap are candidates for historical comparison, not silently adopted defaults. Because the event curve/field factor limits attainable competition values, nominal component ceilings do NOT guarantee actual component shares. Report observed shares and sensitivity: attendance or milestone bonuses must not unexpectedly dominate shooting. Compare best-8/12/16 and full-sum policies, few-event access and identical underlying ability with different attendance. Do not pay Craft XP again in this combined formula when that duplicates competitive shooting rewards; do not add Involvement XP again when attendance already supplies involvement points.

Candidate year-end award eligibility: at least five League shooting days across at least two calendar months; show provisional standings below it. Reconcile with any existing adopted club eligibility before proposing a change. Keep the existing 50% attendance requirement for record eligibility separate unless evidence explicitly makes it a ranking-award rule. Preserve the requested 90% annual attendance badge and 4/10/20-week streaks with calendar/cancellation checks. Joining dates and cancelled/ineligible events need an explicit denominator policy. Do not infer a late joiner attended zero events before joining.

Public ties use the rounded published precision and remain joint; never quietly break them by attendance or identity order. Use exact stored decimals through calculation and half-up rounding only at the declared presentation/ranking stage. Source event tiebreaks remain intact; the club-points rule has its own explicit tie policy.

7. MILESTONES, XP AND AWARD SAFEGUARDS

Use the 120 existing definitions, the five proposed additions and the newer roadmap requirements. Preserve stable historical IDs; resolve legacy 250-shoot/weekly-threshold differences with additive definitions and migration review. Add Steady Aim, More Repeatable, Holding My Level, Sustained Progress and Settled Back In only after checking current catalogue keys and rule support.

Separate earned badge occurrences from point entitlement. Implement highest-tier incremental XP, overlap families, recurrence limits and four capped annual achievement tracks (Involvement, Craft, Progress, Repeatability). Candidate 100-point caps and 10/25/50/100 values remain configurable drafts until reviewed.

Every occurrence and points transaction is idempotent, versioned and backed by canonical evidence. Retain every valid badge but do not pay several times for the same perfect end or a retry. Backfill lifetime XP into the true historical period, not this year's ladder. Keep reversals/supersessions and explanations for corrections.

Prevent circular awards: year-end podium/champion/season-ranking badges cannot add points into the standings that created them. Dependency validation must reject cycles. Singleton/tiny-group placing awards require explicit contested-field rules; no full podium/percentile reward for simply being alone. Preserve original official-category eligibility; grouping changes are not a licence to manufacture competitions.

8. BUILD AND SHIP THROUGH THE EXISTING ARCHITECTURE

Implement pure calculator modules, comparable-input adapters, reusable dependency checks, milestone evaluation, points ledger, season snapshots, bounded workers and atomic publication. Reuse existing code/table contracts rather than introduce duplicate systems. New database objects must be additive and quiver_-prefixed; honour AGENTS.md and existing public/private role boundaries.

The browser must not be able to invent evidence or authorise itself to publish. Support authenticated policy drafts, compare versions, review impacted people/standings, publish the reviewed version and roll back by version. Do not expose private source-review evidence or member data in Git. No service-role key in browser code or committed artifacts.

Build mobile-friendly screens for:
- Profile: current form, progress, consistency, participation, lifetime XP and seasonal breakdown.
- Rankings: clearly separate current form, annual Shirewood Ranking and achievement challenge views.
- Event: position, group size, contested/uncontested status and continuous-points explanation.
- Staff policy simulator: baseline and candidate formulas, reference scale, small-group rules, annual weights/caps, side-by-side rank changes and coverage issues.
- Award archive: year, category, winner/joint winners, evidence/policy version, provisional/final status and correction history.

Each “Why these points?” explanation must show original score, comparator group, n, mean, historical scale/reference, regularisation, standardized difference, field factor, curve, cap, point value, annual inclusion and exclusions. Nontechnical copy should explain “how far above the group average” without pretending a statistical bonus is an official classification.

9. TEST AGAINST FAIRNESS FAILURE CASES

Execute arithmetic fixtures and historical replay; synthetic numbers must be labelled. Include:
- Singleton, two archers one point apart, two far apart, close first/second in a larger group.
- Equal scores/zero spread, near-zero spread, one extreme score and unusually strong/weak fields.
- Same shooting strength with 3/6/12/30 attendances; sparse category versus common category.
- A high performer with limited access; regular moderate performer; rapid improver; returning archer.
- Different bows/classes/gender categories/distances/faces; mid-year division/category changes.
- Tiny/no prior reference data, missing scale, historical results corrected later, no future leakage.
- Duplicate imports, multiple flights, missing/partial arrows, genuine source zero versus no-show, invalid result and unavailable calculator.
- Joint placings, singleton win milestones, caps/overlapping awards, lifetime tier upgrade and historical XP dates.
- Year boundary and Sydney daylight saving; cancelled club weeks; joining mid-year; unknown annual calendar.
- Circular annual champion badge, stale publication, replay idempotency and unauthorised read/write/publish attempts.

Quantify point/rank changes by cohort size, bow/category, event access and source completeness. Test whether close scores earn close points and sparse groups avoid undeserved bonuses. Check statistical scale stability and weak-field incentives. Report unintended incentives honestly; do not claim standardized points eliminate unequal opportunity or make unlike categories equivalent.

10. COMPLETION AND HANDOVER

Do not stop at a plan. Deliver implemented, tested preview work with functioning screens and real supported dry-run calculations. Do not claim database/deployment or historical back-test completion from fixtures alone. If access or a particular scale/calibration is blocked, finish all independent slices, show the exact blocked rule/configuration and provide its next action.

Update the roadmap/handover and source/metric contracts. Identify which Q13-Q20/Q28 items changed and what remains. Record branch, commits/PR, CI, preview URL, database migrations prepared/applied, sampled evidence, back-test coverage, chosen candidate formula, rejected alternatives, policy publication state and rollback procedure.

Before asking for the final new-policy publication decision, present a concrete working preview and a short club decision sheet with actual historical effects, award examples, small-group handling, annual weights, eligibility and missing evidence. Keep existing approved live scoring authoritative until that review is complete. No need to ask me to approve calculations that are still only hypothetical or unbuilt.
