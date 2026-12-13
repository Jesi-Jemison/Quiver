# Quiver roadmap

> Current continuation: staff tenure/mobile fixes (#85/#87) are live; #86 completed 594 normal Data Mage tasks. Review identified 48 pre-first-positive zero registrations across 29 members incorrectly counted by v1. Keep that run unpublished; #88 supplies baseline v2. #84 capture migration is still blocked. Read [CURRENT_STATUS.md](CURRENT_STATUS.md) for verified release evidence, blockers and next actions. Older statements below are historical.


> Current status: [13 December reconciliation](CURRENT_STATUS.md). This supersedes conflicting release, branch, queue and access statements below; dated sections remain historical evidence. PR #61 was superseded by merged #76; #75 access boundary and #82 schema are released. The private archive copy is reconciled; ingestion and calculation publication remain unfinished.

## Current execution order - 6 December 2026

The [six-phase implementation plan](RECOMMENDATIONS_IMPLEMENTATION_PLAN_20261206.md) is the current ordering and review index. It links [UI/mobile](DESIGN_UI_MOBILE_REVIEW_20261206.md), [infrastructure/performance](INFRASTRUCTURE_PERFORMANCE_REVIEW_20261206.md), [queue diagnosis/runbook](CALCULATION_QUEUE_REVIEW_20261206.md) and the [preserved privacy review](DATA_PRIVACY_REVIEW_20261206.md). Existing Q00-Q28 and issues #53-60 remain the canonical work items; no duplicate issues were created.

| Existing work | Updated status / acceptance |
| --- | --- |
| Q03/Q28 | Attendance-only leased worker/review/atomic publication infrastructure migrated as `20261206041206`; remaining metric families, dependency DAG integration, actual Data Mage execution/publication and adopted UI/export summaries still open. 8,602 legacy notifications preserved; 0 eligible/applied supersessions. PR #61 unmerged. |
| Q21/Q24/Q25 / #55 | Positive-attendance dates, separate registration dates, default-unpinned filters and mobile auth containment prepared in PR #61. Not deployed or real-phone accepted. Shared period/cutoff and denominators remain open. |
| Q26 / #54 | P0: public tables/source RPCs expose individual histories; Member directory/public milestones/Mage Coverage gates require coordinated backend/consumer remediation. Privacy R1-R9 preserved. |
| Q07 | Current authority 363 League/15 Non League, 13 manual overrides. Older 376/2 is superseded as a current count. Signed-in Organiser/Data Mage save acceptance still open. |
| #53 | Annual observed mean tenure follows first-positive/period publication contracts; chart not implemented. |
| #56/#57/#58/#59/#60 | Allocation/payment/native RGB/longitudinal/weather scopes retained in phases 4-5; preview work remains branch-only, weather/environment not backfilled. |

The two reviews are completed within declared access/measurement limits, with actual restricted-role journeys and complete production calculation publication explicitly unverified. See the consolidated ledger for committed vs migrated vs merged vs deployed vs live. The older ordered backlog below remains requirements history and detailed scope; conflicting release claims are superseded by this update.


> **Current source of truth:** [Quiver current status, checked 7 December 2026](CURRENT_STATUS_20261204.md). The live event archive contains records for every year from 2014 through 2026 (376 events total). Historical-year availability is not a pending bulk-capture task; per-field evidence review and product backlog items below remain open.

Updated 7 December 2026 against the production results release `4b0bf7a` (PR #62). Older audit sections explicitly retain their historical dates. [Full implementation plan, definitions, data contracts and acceptance tests](QUIVER_FULL_IMPLEMENTATION_PLAN.md).

**Code present is not the same as a working live feature.** Earlier checked lists described branch implementation and overstated product completion. Their original text is retained as [historical notes](archive/DATA_INTELLIGENCE_ROADMAP_20261130.md). This page supersedes their completion and rollout claims.

## 7 December 2026 - results release and rating parity

[PR #62](https://github.com/Jesi-Jemison/Quiver/pull/62) is live. [Draft PR #61](https://github.com/Jesi-Jemison/Quiver/pull/61) remains separate. The live legacy queue check found 9,304 queued notifications and zero derived versions. For Q11/Q19/Q20/Q27/Q28, follow the [Rating, %GMB and ranking work prompt](QUIVER_RATING_PARITY_WORK_PROMPT.md). The first slice is effective-dated category benchmarks, independent decimal %GMB and reconciliation. Independent event Rating and ranking publication require separate parity and eligibility checks. Historical end-note capture remains open beyond the two reference events.

## 7 December 2026 - Shirewood calendar-year awards (next work)

The next Shirewood Ranking work is a season/calendar-year award system. Scope, proposed calculations and implementation sequence are in the [SWFA annual rankings implementation prompt](SWFA_ANNUAL_RANKINGS_IMPLEMENTATION_PROMPT.md). This is a supplementary club feature; it must not change Archer's Diary, Archery Australia, imported source results, or official eligibility/ranking rules.

### Ordered next steps

1. **Recover and map current work.** Check main, open PRs, the Q20 preview, Q28/Q03 metric dependencies, existing milestones, data contracts, and role protections. Reconcile this item with active work before implementation.
2. **Build a historical simulator first.** Use available verified SWFA results from multiple years. Compare fixed placing points, raw event-day standard deviation, and a regularised performance-distance approach. Test subgroup size, scores close together, ties, singleton fields, weak fields, repeat entrants, missing/corrected data, event access, and category changes. Label any synthetic fixtures clearly.
3. **Validate comparison groups and policy choices.** Keep official competitive categories separate. Confirm which rounds, faces, distances, bow divisions, gender categories, and event types can validly share a scale. Document sparse-data suppression and privacy.
4. **Implement calculators and a staff preview.** Show rank/placing, points, category, group size, day mean, comparison spread, bonus breakdown, provisional/established status, and why an entry was excluded. Make point rules and calculation versions reproducible.
5. **Produce calendar-year previews and archived test snapshots.** Use 1 January through 31 December in Australia/Sydney. Keep event performance, consistency, improvement, participation and lifetime milestone XP as separate components; never award performance points for attendance. Preserve joint awards and corrections with an audit trail.
6. **Review with SWFA and pilot without replacing existing official data.** Publish a clearly labelled preview, gather archer/club feedback, compare outcomes to the existing standings, and revise unintended incentives.
7. **Request an explicit club decision before activating awards or changing live points.** Record the approved rules, effective season, appeal/correction process, and rollback plan. Until then, the new standings remain a preview.

The requested idea is to retain an understandable “First” placing while giving similar points to nearby performances and smaller rewards when there are few comparators. The prompt contains a candidate regularised above-mean formula for testing: historical comparison spread stabilises the event-day spread, field-size factor reduces sparse-field bonuses, and a solo entry receives no contested-win bonus. Parameters and the comparison scale are candidates, not adopted rules; choose them only after historical sensitivity tests and club review. A day-only standard deviation can exaggerate tiny score gaps in small fields, so it must not be accepted without those checks.

## 6 December 2026 - weather and physical shooting environment

See [issue #60](https://github.com/Jesi-Jemison/Quiver/issues/60). Add independent Indoor/Outdoor venue environment (existing events default Outdoor, explicitly assumed and editable by Organiser/Data Mage), local shooting window 08:00–11:30 Australia/Sydney, Australian meteorological season, historical weather backfill by verified venue coordinates and cached source observations/estimates. Temperature, apparent temperature, weather condition, rain, humidity, cloud, wind speed/direction/gusts and UV where available. Indoor events retain outside context but are excluded from outdoor exposure analysis; no inference from round or event name. Review shared weather cache feasibility, data provenance, hourly-to-window aggregation and missing values. Include weather filters, event/scorecard context and comparable performance analyses in all three review workstreams; optional weather weighting disabled until validated. Not implemented or backfilled yet.

## 6 December 2026 - consolidated user scope and review handover

New authoritative requirements (not production completion): issues [#53](https://github.com/Jesi-Jemison/Quiver/issues/53) annual mean tenure, [#54](https://github.com/Jesi-Jemison/Quiver/issues/54) permissions (Organisers CAN see all-member performance; Data Coverage/database Data Mage only), [#55](https://github.com/Jesi-Jemison/Quiver/issues/55) calendar year and rolling 12 months, first positive score attendance, [#56](https://github.com/Jesi-Jemison/Quiver/issues/56) target allocation, [#57](https://github.com/Jesi-Jemison/Quiver/issues/57) paid practices and bank-transfer reconciliation, [#58](https://github.com/Jesi-Jemison/Quiver/issues/58) native metrics and RGB/Quiver rating. See [review and implementation specification](REVIEW_SCOPE_20261206.md). Review requirements include full mobile-first UI/UX, data infrastructure, importer resilience, bounded calculation workers, source provenance and performance. Do not confuse proposed or branch-only code with live functionality.

## Event type release (5 December 2026)

PR #47 is merged and its Vercel deployment check passed. Production has 378/378 event types: 376 League defaults and 2 Non League values inferred from event titles. The event list has an audited Organiser/Data Mage manual control; complete live role-specific save/deny acceptance when an Organiser role is configured. The importer applies the title rule and retains manual overrides.

## Update 5 December 2026 (midday)

Done: 13 non-league fun/practice events corrected; importer gate removed; staff Refresh-now queue and button (applied); reconciliation cause found (26 "Unlabelled round" cards). Pending approval to apply: 0003 relabel (merged, unapplied) and 0005 reconciliation matching (prepared). Next: Q28/Q03 bounded calculation stages and first reviewed publication; Organiser role and signed-in acceptance; League-default review.

## Automatic importer (4 December 2026)

Live and scheduled; additive-only writes through the reviewed Data Mage workflow. Rechecks six shoots, fetches missing scoresheets (stages, target faces, distances, ends), stores divisions, classification, handicap and rank, and records registered archers. Verified live: SWFA 43 register recorded (7), six-shoot recheck, 26 missing results backfilled (5,017 results). Next: Q28 per-event and per-member dependencies; per-field coverage audit against current metrics; review of the new-archer, incomplete-scoresheet, unknown-layout and session-round notices; Organiser role and signed-in UI acceptance.

## Verified baseline

- One production main, with Claude's source updater and the scoring workspace merged. Public repo and hosted Actions work.
- Imported through 29 November (production now 5,017 results after the 4 Dec backfill): 4,991 results, 4,976 cards and 75,108 ends. Latest event: 34 result rows, 33 distinct archers, 30 attended; source title SWFA 42 - Non League.
- All 34 latest source competition divisions are stored: DIV 1 = 11 rows; DIV 2 = 7; DIV 3 = 16. Slices A/B now join the safe source projection, retaining manual mapping precedence and explicit conflicts.
- Latest import has 102 ordered stages with observed 20/40/60m WA 122cm faces. One incomplete card is retained and excluded from SWFA Rating eligibility.
- All 4,991 existing results have source %GMB, header Division and actual-score context; 3,726 source Classification labels. All 4,976 cards have 12,485 stages. Original 75,108 ends unchanged. Six cards omit target type in the source.
- 26 unmatched-source issues (resolved 4 Dec by backfilling the 26 missing result rows; the stale issue rows await clearing in Data Mage), zero stored cards missing event/member parents and zero reviewed source assignments.
- Recalculation/development work remains queued; zero sporting derived versions published at release. Queue counts change with scans. PB/rank/streak engines remain incomplete.
- Weightings remains a staff preview, now surfaced as SWFA Rating / Weightings with an icon and Data Mage shortcut. No coefficients or published SWFA Rating have been activated.
- 60 distinct observed round-name strings, not yet a validated round master.

## Current execution handover

3 December local continuation: captured event heading replay is implemented as a private proposal plus the existing reviewed save workflow on `codex/event-heading-replay-20261203`. All 123 Node tests passed. Manual choices, unknown/mixed source types and stale event-row checks are covered. [Replay procedure and limits](EVENT_SOURCE_REPLAY.md). This is prepared code, not a production coverage claim: authenticated apply and hosted parity checks still need the secure Data Mage execution environment.

[Current handover and next executable work](HANDOVER.md) records release evidence, blockers, safe recovery, task order and tonight's two scheduled sessions. Existing-record enrichment is complete; end-to-end calculations and full exports are not.

## Ordered backlog

P0 restores usable access and trustworthy display. P1 completes requested core workflows. P2 covers extended standings and remaining presentation QA. Partial means some plumbing exists, not that the complete requested feature works. Slice references correspond to the full implementation plan.

| ID | Priority | Requirement | Status / gap | Slice |
| --- | --- | --- | --- | --- |
| Q00 | P0 | Paginated Data intelligence, search/filters, indexed matching and accurate timeout/retry errors | Implemented: indexed 20-row source pages, search/date filters, independent sections and accurate retry errors; authenticated first page 410ms | A/H |
| Q01 | P0 | Source header DIV per result, separate Bow Type, safe public projection, manual precedence/conflicts | Implemented safe projection and event/member join; all 4,991 existing result DIVs captured; source projection implemented | B |
| Q02 | P0 | Visible SWFA Rating / Weightings nav, icon, mobile/collapsed access and Data Mage shortcut | Implemented labelled icon navigation and Data Mage shortcut; publication remains Q19 | A |
| Q03 | P0 | Calculation worker, version/status, superseded jobs and current atomic publication | Queue exists, nothing published | A/E/H |
| Q04 | Closed | One-off duplicate login removal, retaining archer history | Completed and audited 3 December; owner removed reusable account deletion from scope | One-off |
| Q05 | P1 | Separate archer record delete/merge, dependency preview and reassignment | Existing member-history delete is not Q04; needs discoverability and live QA | C |
| Q06 | P1 | Filter unmatched sources/records, look up member/event/date, assign, save, reopen and reverse | Search/date pagination and searchable member/event pickers restored; zero source assignments intentionally changed in this release; full correction/reversal acceptance remains C | A/C |
| Q07 | P1 | Default League; title phrase “non-league”/“non league” means Non League; Organizer/Data Mage event-list toggle and override-safe reimport | PR #47 merged; production backfill verified (378 set: 376 League, 2 Non League); Vercel deployment check passed; live role-specific save/deny acceptance remains | B |
| Q08 | P1 | Master CSV lists: members, events, results, rounds and target faces | End-user export centre missing | D |
| Q09 | P1 | All-time/date-range master XLSX and per-event CSV/XLSX with complete pagination | Missing; preserve separate grains, source fields and calculation metadata | D |
| Q10 | P1 | Downloadable observed/validated round and face master lists | Observed round and target/distance CSVs live in Data Coverage; official validation/alias master remains open | B/D |
| Q11 | P1 | Backfill source Rating, %GMB, header DIV and ordered stage distance/face/type/size/variant | Existing corpus captured and live: 4,991 results, 4,976 cards, 12,485 stages; six source-omitted target types need manual review; missing-event discovery separate | B/H |
| Q12 | P1 | Source White/Gold/Master Bowman labels plus separate event awards, claims and issue evidence | 3,726 source Classification labels; 2,563 separate native history entries from 203 verified identities; 14 identity reviews open; club claims/issue workflow remains | B/H |
| Q13 | P1 | Day ranks by comparable Class, club DIV, Gender and Bow Type, combined grouping and ties | Not evaluated; alphabetical source order is not rank | E |
| Q14 | P1 | PB, end/half-round PB, percentile/podium and 5/10/20 percentage-point milestones | Catalogue entries largely exist without finished calculations | E |
| Q15 | P1 | First club shoot, 5/10/25/50/100/200/300/400/500/600/700/800/1000 | Change threshold set, add stable IDs, preserve old evidence | F |
| Q16 | P1 | 4/10/20-week streaks, distinct weeks and calendar/cancellation policy | Existing thresholds/definitions do not meet request | F |
| Q17 | P1 | 90% annual attendance with held-event denominator and year-end award | New; requires verified calendar coverage | F |
| Q18 | P1 | Shoot-on-shoot and Most improved at a shoot; rolling 3/6/12/18/24-month average improvement | Preview utilities exist; published boards/evidence missing | G |
| Q19 | P1 | Guided age/class, Gender, Bow Type, DIV, round, distance and face weightings; review/version/publish separate SWFA Rating | Draft multiplier preview only; activation and full UX open | G |
| Q20 | P2 | Annual attendance/placing points, configured degradation, minimum 50% attendance for records and year-locked standings | Requirements/preview only; separate from source Rating and NRL | G/H |
| Q21 | P1 | Quiver confirmation subject/body/sender, signup inbox/junk/Supabase guidance, resend and expired-link UX | Signup now names Quiver and explains inbox/junk/spam and Supabase sender; SMTP/templates/resend/expiry remain open | A/C |
| Q22 | P1 | Latest-three completed events on demand/Sunday; private proposal, reviewed apply, recalc/publication | Read-only hosted checks work; full production sync missing | H |
| Q23 | P1 | Historical and full-2026 reconciliation, bounded backfill/recovery and per-field coverage | Live archive has 376 events across all years 2014–2026; archive-wide, per-field evidence QA and missing-source review remain open. Do not treat the year archive itself as absent. | H |
| Q24 | P2 | Home/chart/icon/mobile/calendar/milestone presentation and persisted-save QA | Earlier patches need live acceptance and remaining fixes | Across slices |
| Q25 | P1 | Member filters/cards/sorts, recent profile and all-time baseline, claims/avatars | Existing implementation needs live acceptance and outstanding fixes | Across slices |
| Q26 | P1 | Role checks for new admin/export/calculation flows, private evidence and account data, hosted signed-in saves | Foundations exist; each new flow needs success/denial tests | Every slice |
| Q27 | P2 | Optional dated Archer's Diary national-ranking snapshots with exact identity/category matching | Not imported; separate from local ranks; confirm scope before enabling | Deferred optional |
| Q28 | P0 next | Five independent metric systems and reusable completeness dependencies, Coverage issues and routed remediation | Initial persisted readiness/issue-routing framework live; per-event/member dependencies and calculator publication integration remain; see [architecture](METRIC_DEPENDENCY_ARCHITECTURE.md) | Foundation before E/F/G |
| Q29 | P1 next after Q28/Q03 calculation foundation | SWFA calendar-year Shirewood awards with performance-distance points, consistency, improvement, participation and milestone tracks | Prompt and candidate formula documented; not implemented or adopted. Historical simulator and subgroup validation required before pilot or activation; see [implementation prompt](SWFA_ANNUAL_RANKINGS_IMPLEMENTATION_PROMPT.md) | G + new annual awards slice |

The five systems are Native Archer's Diary metrics, SWFA Rating, **Shirewood Ranking**, Milestones and Data Coverage. Shirewood Ranking owns annual competitive/participation points; its settings must not alter performance ratings or unrelated milestone evidence. Every future metric declares evidence, completeness and sample dependencies and automatically routes missing dependencies to deduplicated Coverage/infill/re-scrape/reconciliation/development work. The [architecture](METRIC_DEPENDENCY_ARCHITECTURE.md) defines version isolation, explicit missing-versus-zero states, provenance, invalidation and acceptance gates. The initial annual readiness framework is deployed; per-result/event/member evidence validation and independently published calculators remain open.

## Calculation readiness audit (5 December 2026)

Production has 6 registered metric definitions and 156 readiness evaluations: 25 ready, 27 missing evidence and 104 rule pending. There are 8,600 queued recalculation jobs and 0 published sporting derived versions.

### Read-only attendance and milestone pass

The stored results contain 5,017 rows: 4,505 positive Attended rows and 512 zero-score registrations. They resolve to 4,482 distinct member/event attended pairs. 202/217 members have at least one positive attended event; 15 have none.

| Lifetime attended-event threshold | Members qualifying | Earliest crossing |
| ---: | ---: | --- |
| 1 | 202 | 27 Jul 2014 |
| 5 | 121 | 14 Sep 2014 |
| 10 | 90 | 23 Nov 2014 |
| 25 | 53 | 17 May 2015 |
| 50 | 35 | 2 Oct 2016 |
| 100 | 7 | 6 Sep 2020 |
| 200 | 1 | 22 Mar 2026 |
| 300, 400, 500, 600, 700, 800, 1,000 | 0 | — |

The separate five-League-shoot marker has 121 qualifying members; its earliest crossing is 14 Sep 2014 and the highest observed count is 224. The overall maximum is 225 distinct attended events for one member. These are read-only provisional counts from stored result rows, not saved milestone evidence, club-validated awards or published derived values.

Existing legacy member summaries differ from recomputation for 13 lifetime counts, 22 no-show counts and one member's first/last attended date. All 13 stored lifetime counts are +1; stored no-show values are +1 for 14 members, +2 for 7 and +4 for 1. The row-level causes remain untraced; do not patch the old columns in place.

### Reconciliation performance and current blocker

PR #48 (`920310c5bb7744871606bb120edc5b5f27488b80`) replaces six-row-per-end lateral expansion with per-end arithmetic and passed CI, including SQL regression suites and importer end-to-end. Migration `20261204142129_optimize_quiver_reconciliation_rows` is applied to production. A direct post-migration reconciliation read completed with the same previous totals: 5,021 groups, 2,255 reconciled, 338,307 expanded verified arrow marks, 2,285,640 points, 0 unknown marks and 10,983 unverified ends. This output has a different grain from the public result-summary total of 337,077 arrows; reconcile that difference before presenting expanded totals publicly.

The signed-in Data Mage “Generate dry-run report” still returns `canceling statement due to statement timeout`. The app did not produce a full dry-run or milestone audit; 8,600 jobs remain queued and no derived versions are published. The remaining blocker is the report's authenticated request staying within the 8-second database statement timeout, so split the report into bounded stages and retry each calculation family separately. No output from the failed run was published.

### Publication safeguards

Do not replace legacy summaries or publish sporting outputs until per-event/member dependencies, discrepancy causes, metric definitions, source/calculation version checks and atomic publication have passed. The held-event calendar is not verified complete; this blocks certified annual-attendance awards, not provisional progress counts. SWFA Rating coefficients and Shirewood Ranking policy are not approved/published; retain those systems as separate versions.

## Repository branch status (5 December 2026)

There are no open PRs. PR #47's event-type changes and PR #48's reconciliation optimization are merged; the PR #48 database migration is applied to production. Main is at `920310c5bb7744871606bb120edc5b5f27488b80` before this roadmap update. Ten non-main remote refs remain: the merged timeout-fix branch plus nine stale or superseded branches. Branch deletion is still open because this connected GitHub route has no delete-ref capability. No known required changes remain stranded in those branches.

## Calculation requirements

- Lifetime shoots: one distinct attended club event, not one card/round. Positive result required; zero-score registration is not attendance. Preserve the separate five-official-League-shoot marker.
- Exact denominations: **1, 5, 10, 25, 50, 100, 200, 300, 400, 500, 600, 700, 800, 1,000**. Retire the unrequested 250 threshold without reusing its historical ID.
- Weekly streaks: **4, 10, 20** unique Sydney weeks. Version the calendar/cancellation definition; unknown schedule completeness cannot certify an award.
- Annual attendance: **>=90% of qualifying held events in that calendar year**. Current year shows progress; full-year badge finalises at year close. Keep **>=50% annual record eligibility** as a different rule.
- Ranks: compatible event/session + observed format/stages + Bow Type + club DIV + Class + Gender; valid complete totals descending, ties preserved. Display cohort size, chosen metric and exclusions.
- PBs: later strict improvement over earlier comparable best. First score establishes baseline; no look-ahead, duplicated awards on replay or comparisons across unlike formats.
- Percentage-point gains: a difference between named percentages, not relative percentage growth. Missing historical source %GMB stays missing.
- Improvement: previous comparable shoot for shoot-on-shoot; latest W-month weighted mean versus preceding W-month mean for rolling 3/6/12/18/24. Keep current result versus prior rolling baseline a separate view. Preserve earlier requested 1/36/48/60-month secondary analyses.
- Source Classification, issued awards, national standings, local ranks, annual club points and SWFA Rating are distinct metrics/records.
- Every rule reports Calculated, Insufficient evidence, Rule pending or Recalculation pending appropriately. An unfinished calculator must not look like an earned-count zero.

The full plan records proposed defaults for tie handling, percentile cohort minima, baseline sample sizes, newcomer/calendar treatment and stage weighting. These need versioned club policy, not invented coefficients or claims of official award rules.

## Earlier backlog still requiring live acceptance

- [ ] Home: target ring labels/colours, M/X arithmetic, active-chart counts, **horizontal** common-bow chart, hover/focus/tap totals, shared filters, custom-only date fields and default unpinned filters.
- [ ] Members: all-time default, correct active-only checkbox, mobile card default, stable typing, first/last-name sorting, no directory Round filter, membership length, historical last-seen-relative recent window, explain Unspecified Bow and apply requested attendance/bow exclusions consistently.
- [ ] Profiles: member/filtered-club/all-time comparison, explicitly defined cohort, all-time line independent of date filters, claims/avatar persistence and Register/Sign in/Upcoming controls.
- [ ] Events/scorecards: back navigation; scorecard actions on results only; no upcoming/empty Results action; responsive grouping/cards; modal preserves origin; valid arrows only; hidden blank boxes; larger target and centred X; accessible source links.
- [ ] Milestones: icon upload persistence, badge dimensions/contrast, unique earners/dates, last-12-month counts, downloadable evidence and honest calculation/coverage states.
- [ ] Calendar: original upcoming discovery, notices/cancellations, mobile scaling and future-event ordering.
- [ ] Access/design: Organiser cannot edit Database; restricted tabs stay role-gated; transparent consistent icons, dark headings, navigation and compact layouts.
- [ ] Historical QA: 26 unmatched-source issues, end-review issues, gaps including 2021, complete 2026 audit through November and compatibility with legacy import contracts.
- [ ] Automation: approved Sunday latest-three check and bounded nightly/recovery work, no duplicate schedules and no dry run described as publication.
- [ ] Resolve earlier conflicting Member sidebar-count requests before changing current no-count behaviour. Treat optional public sharing of uploaded photos separately from default avatars.

## Completion standard

Close an item only with code/migration references, meaningful tests, coverage and a verified live workflow. A real import/correction must update affected pages; exports must match stored rows; a current complete derived version must publish; role restrictions and account-history preservation must work. The [full implementation plan](QUIVER_FULL_IMPLEMENTATION_PLAN.md) defines execution order and acceptance.

## Slices A/B implementation - 3 December 2026

- Migration: `202612030001_quiver_access_and_source_views.sql`, applied to production. Private source tables stay private; public fields are an explicitly scoped sporting projection.
- Source stage panel preserves ordered distance, face type/size/variant and repeated distances. Latest event is 34 result dimensions and 102 stages. Reviewed League control retains original source evidence.
- Validation: 100 Node tests and all six PostgreSQL 16 SQL suites passed with the full migration chain. Hosted bot checks verified Data Mage role, 20 + 6 source pages, anonymous private-read denial and a reviewed Follow source Non League save.
- Recalculation remains queued: zero derived versions are published. No new PB, rank, streak, export or rating publication is claimed. Historical evidence audit and scoring preview load only on request.

## Dependency readiness release - 3 December 2026

The first persisted framework is implemented: private code-owned metric/check registries, versioned annual readiness evaluations, deduplicated issues and routed jobs, source-change scan invalidation, a bounded signed-in scan worker and a staff Data Coverage panel. Opening the panel as Data Mage evaluates the selected year; Organisers can read status. Raw source updates queue affected years automatically. Scans do not import facts or publish sporting metrics.

Initial checks cover original %GMB presence, captured header DIV and observed structured stage dimensions. Missing approved rating/ranking/milestone publication and a verified calendar create development/manual-review jobs. Readiness is not a calculated metric. These annual checks are deliberately conservative; they do not certify per-result arrow completeness, award eligibility, all historical source discovery, or every future calculator. Per-event/member dependency adapters and independently published calculators remain the next integration work.

Validation: 104 Node tests; seven PostgreSQL suites against the complete migration chain. Regression fixtures cover anonymous denial, idempotent scans/jobs, source-change invalidation, worker refresh, ranking isolation and valid zero versus missing evidence.
## Historical source enrichment release - 3 December 2026

Part 1 now performs real source replay/backfill rather than only creating readiness jobs. All 4,991 existing results have source %GMB and header Division; 3,726 have a published Classification label. All 2,136 historic handicap cases preserve the recorded adjusted total and expose Actual, adjustment and allowance separately. The 2019 Change column is parsed explicitly. No explicit source placing is published in these imported result tables; ranks stay missing.

Raw HTML is retained in the private source archive with content hashes and URL manifests. Source-only enrichment checks exact scorecard identity and unchanged recorded score/round/Bow Type, audits changes and preserves original arrows. Existing card stages can be enriched without creating duplicate cards. Original pipe-joined source URL text is retained while the structured source URL array is repaired. Per-round stages stay distinct on combined cards.

Separate published award/classification/record history is captured from Awards.aspx after unique exact name-and-club matching. Blank issuance is not proof of an award issued, annual classification history is distinct, and external event evidence is not attached to a club event by guesswork. Unmatched source identities remain explicit review work; source classifications are never silently converted to earned Quiver milestones.

Data Coverage shows current source enrichment separately from workbook snapshot counts, with downloadable observed round and target/distance catalogues. Event results expose original/actual/adjusted score context and linked source award evidence. SWFA Rating previews use actual shooting points where supplied, retaining the original score field.

Validation: 116 Node tests and eight SQL suites against the complete migration chain. Production source audits and final field/stage coverage checks accompany release acceptance. Historical event discovery beyond existing records and new calculated rankings/PBs/streaks remain later work.
Final source acceptance: all 4,976 stored cards have 12,485 observed stages; all 4,991 existing results have %GMB, header Division and actual-score context. Original 75,108 ends remain unchanged. Six 2016 cards supply diameter and No X but omit face type; preserve the unknown type and route to recorder verification rather than repeatedly scraping or assuming WA. All 217 member award lookups were checked; historical club evidence resolves 203 identities, with 14 still requiring an exact native identity. A Data Mage review CSV exposes those remaining cases. Source record rows with an absent label remain nullable, preserving the published date/score without inventing a round.

[Final source enrichment acceptance](SOURCE_ENRICHMENT_ACCEPTANCE_20261203.md) records verified counts, original-data preservation, and the explicit remaining source omissions/identity checks.

3 December member directory continuation: a review branch adds combined Bow Type, club Division, Gender and Class grouping for the displayed page and proposes a bounded source DIV projection (`202612030013`). Node tests on the pre-#27 main passed 118/118; no migration or live UI acceptance. PR #27 merged while this branch was being prepared, but its production replay remains pending. See HANDOVER.md for the next executable actions.

Follow-on Event Results slice (stacked on PR #30): each stored result is shown individually with source score context and an ordered stage breakdown, including source stage totals and target dimensions from proposed migration `202612030014`. No combined result total is assigned to one stage. PB remains pending. Focused UI tests: 36/36; migration parsed and applied in an isolated cluster. No production application or visual acceptance.

Staff export slice stacked on Event Results: proposed `202612030015` supplies staff-gated paginated source pages, with a secure CLI for master/per-event CSV and all-time/date-range/event XLSX at separate table grains. SQL role and 251-event boundary tests plus file-format fixtures pass. [Export operation and limits](STAFF_EXPORTS.md). Production migration and authenticated live export remain pending; concurrent changes are not an atomic export snapshot.

Review chain: [#30 member grouping](https://github.com/Jesi-Jemison/Quiver/pull/30) -> [#31 individual results](https://github.com/Jesi-Jemison/Quiver/pull/31) -> [#32 staff exports](https://github.com/Jesi-Jemison/Quiver/pull/32). Full stacked Node suite 129/129; targeted SQL export fixture passes. These are review branches, not live features. The authenticated event-heading replay and export acceptance remain the next production checks after controlled merge/migration.


### Source review identity continuation

PR #33 adds migration 0016 for exact member-number precedence and canonical URL alias duplicate checks. An isolated PostgreSQL fixture passed; no live assignment or production migration was made. Release after the stacked PR chain and review live identities with Data Mage access.


### Main merge checkpoint

PRs #30-#33 merged in order to main at `d05b2b2a67dbaac82a9f050f4c00fa1c413739a1`. This is code delivery only. Production migrations 0013-0016, PR #27 source proposal replay, authenticated export and live parity checks remain pending. The targeted fixtures passed; historical standalone RLS regression remains failing. Next: investigate that fixture, apply authorised migrations, then verify live staff and public behaviour.


### Production schema checkpoint, 4 December 2026

Migrations 0013-0016 and the follow-up staff export grant migration are applied. The normal isolated PostgreSQL chain and intelligence/RLS plus eight focused SQL regression files passed; 129 Node tests passed. Anonymous staff export execution is now denied in the production catalog. Public member Division projection returns 217 rows. Authenticated UI/export acceptance, the reviewed event-heading proposal, unmatched-source assignments and importer PR #23 remain open. See handover for exact release evidence and next action.


### 4 December 2026 production acceptance and canonical references

The reviewed event-heading replay is applied in production and its final preview shows zero changes for 376 covered events. The Data Mage export API passed a full paginated live read, second Events page, unique IDs/count checks and anonymous denial; workbook opening and ordinary role sessions remain to verify. [The 2022 SWFA outdoor round definitions](SWFA_OUTDOOR_ROUNDS.md) now have 38 named variants in a readable list and machine-readable club reference. Actual event stages retain precedence. The old quiver.jesicat.online URL redirects to production. The unused private repo cannot yet be deleted: 24 historical workbook/ZIP files and five open PRs require private archival and reconciliation. [Retirement gate and inventory](LEGACY_SOURCE_INVENTORY.md). Continue source preservation, importer comparison and staff-role/XLSX acceptance before broader metric phases.
