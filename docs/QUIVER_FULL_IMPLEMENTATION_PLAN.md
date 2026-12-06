# Quiver full implementation plan

> 6 December authority: [consolidated recommendations/six-phase plan](RECOMMENDATIONS_IMPLEMENTATION_PLAN_20261206.md), [review scope](REVIEW_SCOPE_20261206.md) and issue #54 supersede conflicting older visibility, first-seen and task-order wording. First seen/First Club Shoot = first positive-score attended event, registration separate. Privacy remediation and complete calculation-family publication remain outstanding. Backend attendance migration `20261206041206` is applied; PR #61 unmerged; no new sporting publication or legacy supersession. Reports are linked from the consolidated plan and handover.

Updated 5 December 2026. The live site has event records in every year from 2014 through 2026; see [current status](CURRENT_STATUS_20261204.md). Historical data presence does not certify per-field source, scorecard, award, or calculation completeness. The detailed audit baseline below is from 3 December and main `37a6ec1068dfa8897b7c2a35d4996abb4a6f7ce4` (PR #26); it remains historical. Production has advanced; use the [current status](CURRENT_STATUS_20261204.md) for current counts and open tasks. Product requirements from the owner's screenshots and feedback were checked against that 3 December release and live database. This is a plan, not a claim that the features below have shipped. The live status and ordered backlog are in [the roadmap](DATA_INTELLIGENCE_ROADMAP.md).



**Live release checkpoint — 5 December 2026:** PR #47 merged the League-default / Non League title rule and event-list control; production has 378/378 classified events (376 League, 2 Non League). Six sampled saved titles matched. PR #48 merged as `920310c5bb7744871606bb120edc5b5f27488b80` and its SQL migration `20261204142129_optimize_quiver_reconciliation_rows` is applied in production. CI passed Node, SQL regression and end-to-end importer checks. The direct reconciliation function now completes with 5,021 groups and 2,255 reconciled, but the authenticated dry-run still times out; there are 8,600 queued jobs and 0 published derived versions. A read-only attendance pass found 4,482 unique member/event pairs and provisional lifetime milestone counts, documented in the [current status](CURRENT_STATUS_20261204.md), [roadmap](DATA_INTELLIGENCE_ROADMAP.md) and [handover](HANDOVER.md). Split the app report into bounded stages before retrying; no calculation output has been published.

## 1. What the audit establishes

| Finding | Evidence | Consequence |
| --- | --- | --- |
| Latest event is imported | 4,991 total results; 34 from 29 November; 34 associated scorecards, 102 stages and 510 ends | The previous empty-event import problem is resolved |
| Source division display is connected | Safe source projection joins event/member views; all 4,991 existing results have header DIV | Manual mappings retain precedence; do not regress Bow Type / club DIV separation |
| Existing-record enrichment is complete | 4,991 result source facts, 3,726 Classification labels, 4,976 staged cards, 12,485 stages, 2,563 native history entries | Six source-omitted types and 14 award identities remain manual review; missing historical event discovery is separate |
| The weighting builder is visible | SWFA Rating / Weightings navigation, icon and Data Mage shortcut live | Guided policy UX and reviewed publication remain unfinished |
| Drafts are previews | Zero policy drafts; no coefficients or production rating output activated | Do not describe the draft builder as a published rating engine |
| Sporting calculation publication is not operational | Initial readiness worker and dependency issue routing live; zero sporting derived versions published at release | Implement independently versioned sporting calculators and atomic publication; scans are not calculations |
| Many badge rules are placeholders | PB, percentage-point and rank rules are marked Not evaluated | Zero currently confuses unavailable calculation with genuinely unearned awards |
| Data intelligence pagination is restored | Indexed 20-row pages, independent sections, search/date filters and accurate retry errors live | Complete real assignment/reversal acceptance; preserve query performance |
| Queue candidates differ from orphaned records | 26 unmatched-source issues; zero stored scorecards missing event/member parents; zero reviewed source assignments | Reconcile the source issue, existing results and stored card before inserting anything |
| Existing member deletion is not account deletion | A member-history delete workflow exists; the Data Mage roles panel has no Auth-account delete endpoint/action | Removing an email login needs a separate server-side Auth administration flow |
| Observed catalogues are downloadable | 60 raw round names and 27 target/distance combinations in Data Coverage | Validate official definitions and aliases without rewriting observed source data |

The requested duplicate organiser login was removed as an audited one-off operation on 3 December. No archer, result, scorecard or end was deleted; both Data Mage accounts remain. The owner explicitly removed reusable login-account deletion from scope. Account identities stay out of this public repository.

## 2. Delivery order and acceptance gates

Slices A/B were implemented and released through PR #24 on 3 December: paginated staff review, visible Weightings, safe source DIV/stage display and reviewed League controls. Hosted authenticated checks and production UI confirmed the queue, navigation, duplicate-account absence and latest 102 stages. Calculation publication remains unfinished. The initial persisted readiness framework and PR #26 source enrichment are now live. Extend the [five-system dependency architecture](METRIC_DEPENDENCY_ARCHITECTURE.md) as the shared foundation for E/F/G: Native Archer's Diary metrics, SWFA Rating, Shirewood Ranking, Milestones and Data Coverage retain independent versions and policies. Every metric must surface missing/insufficient evidence and automatically route repair work; ranking settings must not rewrite unrelated ratings or milestones.

Each slice uses a short feature branch from current main, a reviewable PR, relevant tests, migration checks on disposable PostgreSQL 16 and a live smoke test after release. Keep one production main. Do not mark a feature complete solely because its SQL or a fixture test exists.

| Slice | Deliverable | Dependencies | Done when |
| --- | --- | --- | --- |
| A | Restore usable Data Mage, matching and Weightings entry points | None | Staff can find Weightings on desktop/mobile/collapsed sidebar; matching queue opens without loading all history; timeouts are explained accurately |
| B | Join source dimensions and expose League controls | A | All 34 latest results show their correct DIV; stage face/distance and original source fields remain intact; overrides survive reimports |
| C | Reconciliation forms and signup/email completion | A, B | An unmatched source can be searched, assigned, saved, reopened and reversed; email confirmation is recognisably Quiver |
| D | Master CSV, event CSV and Excel export centre | B | Complete paginated exports match database counts and filters; a workbook retains separate data grains without multiplied scores |
| E | One calculation engine, ranks, PBs and percentage points | B; sufficient reconciled source history | Published results match independently checked examples; ties, small cohorts and exclusions are visible |
| F | Attendance denominations, weekly streaks and annual attendance | E; complete held-event schedule for annual awards | Exact requested thresholds work, one event counts once and missing calendars do not become false awards |
| G | Rolling improvement and usable SWFA Rating administration | E; policy settings | Shoot-on-shoot and all five requested rolling windows produce explained, reproducible results; source values are never overwritten |
| H | Historical enrichment, automatic recalculation and release QA | A-G incrementally | Latest-three refresh and historical batches have durable reports; stale jobs are superseded; a complete current derived version is published and shown |

A-D can be delivered before every historic metric is complete. Exported and displayed calculation fields must then say Not calculated or Insufficient evidence, rather than inventing a value. H's queue/worker work starts in A and is completed as each calculation ships; it is not postponed until the end.

## 3. Accounts, archer records and matching

### Login account management

The duplicate-login request is complete as a one-off. Do not build reusable login deletion/disable/search administration for this request. Existing sporting-record delete/merge remains a separate workflow with dependency checks and reviewed changes. Never silently cascade sporting history when removing a login.

### Reconciliation

- Split the queue into paginated Unmatched sources, Existing records needing correction, Conflicts and Resolved. Add filters for member number/name, event/date/year, original event ID, source URL and status.
- Provide searchable member and event pickers, a date field, original source preview, existing-result/card lookup and a proposed before/after link preview. A select containing every record is not the finished UX.
- Exact source IDs and canonical URLs take priority; show candidate reasons and ambiguity. Do not guess from name alone. Distinguish generated Quiver archer IDs from official club membership numbers.
- Save through the reviewed, transactional assignment workflow with stale-version checks, a unique source fingerprint, provenance, actor/time, duplicate detection and rollback history.
- Support correcting an existing card's parents and affected end/member references as well as associating a previously unmatched source URL. A source relationship is not proof that missing arrows have been imported.
- On save, resolve/reclassify the source issue and enqueue calculations only for affected records. Reopening the event and member must show the persisted relationship. Repeating a save must not duplicate a card or person.

## 4. Data contracts and source ingestion

| Product field | Source | Treatment |
| --- | --- | --- |
| Bow Type | Results table's Division column | Preserve raw value; apply only reviewed aliases for display |
| Competition Division | Heading preceding each results table, such as DIV 1 | Attach the heading's division to each row in that table; never infer solely from round name |
| Class and Gender | Source result row | Preserve event-time category; do not rewrite history from today's profile |
| Round | Named shoot/round format, such as Grange, Darwin or Newcastle | Preserve raw name and link to an observed/validated round catalogue |
| Distance | Each scorecard stage | Numeric metres plus original text; preserve ordered repeated-distance stages |
| Face type | Each stage, such as WA | WA means World Archery; store code plus original source text |
| Face size | Each stage, such as 122cm | Store numeric centimetres separately from face type and spot/ring variant |
| Source Rating and %GMB | Published results row | Independent source fields with URL/date; no fabricated formula or zero-fill for missing values |
| Source Classification | Published results row, such as White, Gold or Master Bowman | Preserve the exact recorded label; not proof that a formal award was issued |
| Award/claim/issue | Event Awards page or recorder-confirmed issue record | Store separately from classification: source label, event/date, recipient/category, status, evidence and issue/approval date when available |
| League status | Event source heading/title plus reviewed override | One canonical event field; do not maintain competing live flag tables |

Expose a safe result-level division projection keyed by `result_id`: a single valid manual override takes precedence, otherwise use the captured source division. Conflicting overrides stay unresolved. Do not publish raw source cells, private notes or account identities just to display DIV 1.

For a person shooting several rounds, retain separate results and the division of each result. An event-level member row may display multiple divisions; it must not choose an arbitrary first division. Display staff conflict evidence without multiplying result rows in joins.

Maintain `quiver_event_source_details.shoot_type` as the League authority. Add a plain League / Non League / Needs review control to event administration, with reason, source value and override history. Preserve explicit manual choices on subsequent imports. Define how mixed-session events are treated rather than silently classifying the entire event as league.

Build an event-discovery check followed by capture, parser validation, comparison, reviewed apply, recalculation and publication. Fetch the latest three completed club events on demand and on the approved schedule. The existing scheduled workflow checks sources; it is not an automatic production importer. Persist private proposals/reports before applying so a successful dry run cannot be mistaken for published results.

Backfill original ratings, %GMB, source classifications, header divisions, stage face/distance and event-award records in bounded date batches. Reconcile with existing IDs first. Record per-year/per-field coverage; avoid blanket replacement of the workbook or duplicate imports. Failed/empty extraction is not evidence that a historical event had no results.

### Round and target master lists

Create a Round catalogue with stable ID, raw names/aliases, discipline, ordered stage pattern, arrow opportunities, scoring maximum when verified, rule/source version and observed/validated status. Create a Target face catalogue with type, diameter, scoring rings, spot arrangement and variants. Distances and faces on an actual scorecard remain the observed truth even when a named-round definition differs; raise a conflict instead of rewriting them. Both lists are downloadable.

## 5. Master and event downloads

Add an Exports page for Organisers and Data Mages, plus Download CSV / Excel on each event. Public/member exports, if added, must follow that role's existing visibility and row scope. Default club exports contain sporting records; Auth emails, login IDs, private matching notes and credentials are excluded. Data Mage account exports are a separate explicit scope.

Selectors: all time, calendar year or inclusive From/To dates; optional events, members, Bow Type, Competition Division, Class, Gender and League status. Master member and round lists have an explicit All records mode. A date-scoped member export includes members represented in that period and labels period statistics separately from lifetime statistics.

| Download | Grain and contents |
| --- | --- |
| Members CSV | One archer; number/name, first/last seen, requested attendance/profile statistics; period and lifetime definitions labelled |
| Events CSV | One event; identity/date/title, source/manual League status, distinct registrations/attendance/no-shows, source link and coverage |
| Results CSV | One source result per event/member/round/session; original score/average/Rating/%GMB/Classification, Bow Type, DIV, Class, Gender, validity flags and links |
| Rounds and faces CSV | One catalogue item, with raw aliases, definition status and source/version |
| Event workbook | The selected event's results, members, scorecards, stages, ends/arrows, source classifications/award records, calculated ranks and exclusions when available |
| Master date-range workbook | All matching records with the same sheets and a data dictionary; not just the visible page |

Excel sheets: Readme/Filters, Members, Events, Results, Scorecards, Stages, Ends, Arrows, Rounds, TargetFaces, SourceClassifications, AwardIssues, EventRanks, Milestones, CalculationCoverage and Exclusions. Include source/current calculation version and export time in Australia/Sydney. Sheets not yet calculated must explain their status.

Use separate grains to avoid a result total being repeated once for every arrow. Include stable join keys. Only provide a denormalised Results sheet with explicitly aggregated stage descriptions, never a score-summing cross join. Show repeated-distance/different-face stages separately.

Page through every row, retain a consistent data version, support cancellable generation/progress for larger workbooks and split sheets before Excel row limits. Preserve numbers, dates, nulls, M and X. Make CSV UTF-8, escape spreadsheet formulas in source text and quote delimiters/newlines correctly. A source `%GMB` of 20.50 must not become 2050% in Excel: retain its raw value and define any formatted percentage conversion explicitly. Values above 100% remain valid source values.

Acceptance: source row counts, sums and selected dates match SQL; tests exceed one API page; one multi-round archer, one incomplete card, Unicode, commas, formula-like names, missing fields and tied ranks export correctly. Open generated files in Excel-compatible software and inspect sheets/types.

## 6. Calculation rules and rankings

These are proposed implementation defaults, not claims of existing club approval. Store decisions as versioned policy rather than hardcoded milestone-ID ranges. Every calculated item needs its inputs, eligible sample size, exclusions, comparator, source/calculation version and achieved date.

### Comparable event ranks

Default cohort: event/session + observed round/stage format + Bow Type + Competition Division + Class + Gender. The format includes stage order, distances, face types/sizes/variants and arrow opportunities. No raw-total rank across unlike formats. Missing or conflicting dimensions produce Not rankable with a reason, not a guessed category.

Within a cohort, sort eligible complete official totals descending. Use competition ranks for ties: 1, 1, 3. Apply a source/ruleset tie-break only when that discipline's rule and the required counts are verified; otherwise retain joint placings. Exclude non-attendance, invalid/incomplete performances and unresolved duplicate results from performance-award eligibility while retaining their source rows and recorded attendance.

Expose category filters and combined grouping, plus labelled boards for class, club division, gender and Bow Type. If a broader board would mix incompatible raw formats, split its subgroups or offer a separately labelled approved Rating/SWFA Rating comparison. An archer with no eligible result is Not ranked, not last place. Keep cohort counts visible; a solo entrant can have rank 1 of 1 without being described as a competitive percentile achievement.

Suggested percentile-badge rule: rank / eligible cohort size <= the threshold, preserving all ties at the cutoff. Minimum cohorts: 4 for top 25%, 10 for top 10%, 20 for top 5%. These minima and the handling of podium awards in tiny groups require a recorded club decision. Do not award top 5% to the only entrant.

### Archer's Diary rankings

The current updater captures source score, average, Rating, %GMB and Classification from event results. It does not import a separate national ranking snapshot. A row's position in an alphabetical source table is not a placing.

Store an actual source placing only when a recognised source column or ranking page supplies it, alongside scope/category, date, rank type, source URL and captured time. Keep `source_rank`, locally calculated `event_rank`, annual `club_points_rank` and any `national_rank` distinct.

The public AA National Ranking List is separate from club standings and includes its own eligibility/approval and rating-degradation rules. A future read-only NRL importer needs an explicit member identity match, scope/category and dated source snapshot. Do not manufacture a national rank from raw club totals or claim that a local points ladder is imported from Archer's Diary.

### PBs and percentage points

Compare only the same member and comparable format. An initial qualifying performance establishes a baseline. A later score strictly above the greatest earlier comparable score earns a new PB; equality is a matched PB, not another new PB. Earlier means before that shoot; exclude same-day records when their order is unknown. Backfills may move the true achievement date earlier, so publication must be versioned and idempotent.

End and half-round PBs require verified end/half definitions and complete opportunities; do not define a half as an arbitrary number of loaded rows. Publish evidence for existing PB-count and season rules when their input coverage is sufficient.

For percentage-point milestones use a named percentage metric and comparator. Recommended comparable-format accuracy is 100 * verified points / verified possible points. A move from 60% to 70% is +10 percentage points, not +10% relative improvement. Configure the existing +5/+10/+20 point thresholds against a stated previous-shoot or prior-PB baseline, and keep those two achievements separate. Source %GMB point changes can be offered separately only where both original source values are present and comparable. Never fill missing historic %GMB with zero.

## 7. Attendance, streaks and annual eligibility

Required lifetime shoot denominations: **1 (First Club Shoot), 5, 10, 25, 50, 100, 200, 300, 400, 500, 600, 700, 800, 1,000**.

One distinct held club event with a valid positive result counts once per archer, regardless of several rounds/cards. Zero-score registrations are not attendance. Use event date order to derive the threshold's first achieved date. Keep this attendance rule separate from the stronger completeness requirement for performance awards. Preserve the separately requested five official League-shoot marker.

Add missing thresholds with new stable rule IDs. Retire the old unrequested 250-shoot catalogue entry from the current set rather than repurposing its ID and silently changing historical evidence. Preserve earlier award records and icon choices through migration.

Required weekly streak badges: **4, 10 and 20 weeks in a row**. Count unique Australia/Sydney club weeks, not number of events or result rows. Default literal interpretation is adjacent ISO weeks with at least one attended qualifying event. Year boundaries must work. A cancelled/no-shoot week cannot falsely break an eligible-event streak, but skipping it changes the meaning from literal consecutive calendar weeks: provide an explicit approved calendar policy and label the selected definition. While schedule completeness is unknown, show provisional evidence/reason instead of certifying a streak. Retire obsolete 26/52-week thresholds without destroying old evidence.

Annual 90% attendance: distinct qualifying events attended / qualifying events actually held in that calendar year >= 0.90. Exclude cancellations, future shoots and verified non-shoot listings. Display numerator/denominator and coverage. Current year is year-to-date progress; the full-year badge finalises after year close. Use a full calendar-year denominator by default as requested; a join-date-adjusted newcomer award would be a separate policy.

The existing minimum **50% annual club attendance for record eligibility** remains a separate rule. It is not replaced by the 90% badge. Define the qualifying club-event population consistently, with League-only filtering only for explicitly League-specific rules.

## 8. Improvement and SWFA Rating

Required views: shoot-on-shoot improvement and Most improved at an event; rolling **3, 6, 12, 18 and 24 months**. Preserve the earlier requested rolling 1-month, 36-, 48- and 60-month analyses as secondary views.

- Shoot-on-shoot: current eligible performance minus the most recent earlier comparable performance. If none exists, display First comparable shoot. The event's Most improved board orders positive differences among eligible entrants with a comparable baseline; show both performances and joint winners.
- Rolling improvement: compare the arrow-weighted mean in the latest W-month window with the immediately preceding W-month window for W in 3/6/12/18/24. Keep current performance versus its preceding W-month baseline as a separate labelled view; they answer different questions.
- Define windows with a selected Sydney cutoff and calendar-month subtraction, not fixed 90/180-day approximations. Store exact start/end boundaries. Use half-open, non-overlapping windows. Require sufficient valid evidence in both windows; proposed minimum is three distinct comparable shoots per window, configurable and visible.
- Use a common comparable metric/cohort. For accuracy, pool verified points and possible points instead of averaging precomputed percentages. Rank percentage-point improvement rather than raw score differences across different maxima. Source Rating and an approved SWFA Rating may have separate boards with their own eligibility.
- Separate positive improvement, matched performance and decline; show incomplete history or category/format changes rather than assigning zero improvement. Corrected historical sources must rebuild affected histories without double-awarding badges.

Rename the sidebar to SWFA Rating / Weightings, add an icon and a Data Mage shortcut, and preserve staff authorisation on every endpoint. Build a normal guided editor for age/class, Gender, Bow Type, club DIV, round, observed distance and face size/type/variant. Show baseline metric, rule overlap handling, examples, affected counts, excluded records, effective dates and before/after preview.

Keep `swfa_rating` as a separate derived output with policy/version and an explanation; do not overwrite `score`, source `rating`, `gmb_percent`, classifications or arrows. Preserve per-stage data and make the aggregation of different distance/face factors explicit. A mixed-stage shoot must not acquire one arbitrary face size. No club difficulty coefficient is activated without an explicit saved setting and review.

Annual points standings remain separate: configured attendance and 1st/2nd/3rd points, tie treatment, any age degradation, the 50% eligibility rule and a calendar-year boundary. The year-end result needs a frozen source/policy version with audited corrections, rather than a permanently moving rolling table.

## 9. Recalculation and performance

Break the current queue RPC into paginated reads with counts and stable cursors. Normalise canonical source identities/fingerprints once and index exact event/member/source keys; avoid repeatedly scanning every scorecard and nested URL array for each queue candidate. Fetch source evidence on demand. Test the real RPC query plan and authenticated response time before raising any timeout.

Separate matching, classifications, calculation status and job history so one slow section cannot blank the whole workspace. Replace the blanket missing-migration message with distinct timeout, permission, missing-schema, network and empty-state messages plus Retry. Never expose private SQL errors or evidence publicly.

Coalesce row-trigger bursts into affected event/member batches. Supersede obsolete queued source versions without calling them successfully completed. Process the newest eligible source version, preserve failure/retry reports, and publish a complete derived snapshot atomically only if its expected source version is still current. Keep the last completed version visibly dated while a rebuild runs; never mix new ranks with older milestone counts unnoticed.

Calculate attendance, ranks, PBs, improvement and badge evidence through one shared, versioned rules contract used by SQL/worker, UI and exports. Replace magic milestone-ID ranges with explicit metric/threshold definitions. Every badge needs a state: Calculated and earned, Calculated and not earned, Insufficient evidence, Rule pending, or Recalculation pending. A zero count is only valid for a completed eligible calculation.

## 10. Quiver confirmation emails

Immediate signup copy: "Check your inbox and junk/spam folder for your Quiver confirmation email. We currently send confirmation emails through Supabase. Follow the confirmation link, then return to Quiver to sign in." Keep the sender wording configuration-aware once branded delivery is active. Add clear expired-link and resend states with rate-limit feedback.

Configure a Quiver subject, body and confirmation button, preserving the supported confirmation variable and the production redirect allowlist. Sender branding is separate from template text: a custom SMTP provider and verified sending domain are the production path for a Quiver sender name/address. Configure sender authentication and disable click tracking that would rewrite confirmation links; keep SMTP credentials server-side.

Check the project's plan and template permissions before promising that default-provider templates can be edited. Supabase's June 2026 change restricts template customisation for new free projects using its default email service; existing projects and custom SMTP have different rules. Its default sending service also restricts delivery and is not the production mail solution. Do not disable confirmations just to hide the sender problem. Test signup, confirmation, resend and recovery with real authorised test accounts across inbox/junk folders.

## 11. Remaining earlier requests to validate and finish

Treat earlier checked implementation notes as history, not proof of live usability. Recheck these after each relevant slice:

- Members: all-time default, active-only toggle, mobile card default, stable typing filters, first/last-name sorting, no round directory filter, membership length, explain Unknown/Unspecified Bow, exclude truly non-attending/no-bow rows only where requested, and confirm whether a sidebar member count should return (earlier requests conflict).
- Profiles: last-seen-relative recent window, all-time comparison line unaffected by date filters while retaining a labelled comparable population, profile claims and avatar upload, consistent buttons and upcoming-event ordering.
- Home: correct target/ring labels, M and X treatment, active-chart numbers, horizontal common-bow chart, hover/focus/tap totals, global year/custom-date filters, default unpinned state and consistent cross-filtering.
- Events/scorecards: scorecard actions on results only, no Results action for future/empty events, responsive table/card views, back navigation, modal context retained, valid-arrow counts, blanks not rendered as misses, larger target view with X centred, and original source links.
- Milestones: icon upload/save verification, consistent badges, unique earners and achievement dates, last-12-month counts, downloadable earners, clear calculation/coverage state and no duplicate evidence. A missing/unfinished rule must not look like an earned-count zero.
- Calendar: original upcoming-event discovery, distinguish event notices/cancellations, mobile scale and future-event controls.
- Access/design: Organiser cannot edit Database; member/coverage/milestone pages respect roles; transparent consistently sized icons, readable dark headings, navigation controls and compact layouts.
- Historical QA: unresolved source matches, end-review issues, 2021/other historical gaps and full 2026 reconciliation through November. Reconcile the legacy repository/import contracts before reusing its jobs. A successful latest-event import does not certify the whole archive.
- Automation: the previously requested latest-three Sunday check, bounded nightly/backfill/recovery batches, worker health and retry reporting. Review existing schedules before enabling another copy; a read-only check must never be reported as a published import.
- Optional photo publication: default avatars work separately from private uploaded photos; public sharing requires an explicit product choice rather than broadening private storage.

## 12. Release acceptance

Use fixtures and real reviewed examples for: same member/two rounds; different DIVs in one event; 60m/40m/20m stages; repeated distance with different faces; M, X, blanks and incomplete scoresheets; source classification versus an issued award; tied and solo ranks; cohort cutoffs; first score versus PB; 5/10/20 percentage-point gains; year/leap boundaries; streak gaps/cancellations; 90% annual attendance; all lifetime thresholds; all rolling windows; late backfill; stale writes; repeated import; disabled/last-admin accounts; and exports larger than one API page.

Release proof must show actual signed-in Data Mage saves, Organiser/member denial where applicable, refreshed event/profile values, source-to-export parity, one complete current calculation publication and a verified deployment from main. Do not reuse "all tests passed" to imply these manual workflows were exercised when only fixture tests ran.

## Primary references

- [Supabase Auth Admin deleteUser](https://supabase.com/docs/reference/javascript/auth-admin-deleteuser)
- [Supabase email templates](https://supabase.com/docs/guides/auth/auth-email-templates)
- [Supabase custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp)
- [Supabase June 2026 free-tier template change](https://supabase.com/changelog/46599-changes-to-email-template-customisation-on-free-tier)
- [Archer's Diary National Rankings](https://archersdiary.com/NationalRankings.aspx) and [existing primary-source rules review](ARCHERY_RANKING_AND_RULES_REVIEW.md). The ranking page was search-indexed during this audit; direct retrieval was unavailable, so no fresh national standings were imported or certified.
- [World Archery rules](https://www.worldarchery.sport/rulebook). Do not infer a stage's actual face/distance from a general rule table when its original scorecard is available.

## Part 1 source completion evidence

See SOURCE_FIELD_CONTRACT.md and the roadmap's historical enrichment release entry. The backfill has enriched the existing result corpus and retains private source captures. Handicap Actual and adjusted totals are distinct native fields; original stored scores and arrows remain intact. Source award histories and issue state are separate from result Classification labels. Evidence that is not explicitly published, including source places, is left missing. Ambiguous award identities require reconciliation rather than an invented award or zero.
