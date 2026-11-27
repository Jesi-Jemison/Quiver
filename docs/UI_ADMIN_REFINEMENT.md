# UI, UX and Administration Refinement

Feedback: 27 November 2026. Implementation is isolated on a review branch.

## Implemented

- Ten correctly coloured scoring rings, aligned score labels, separate misses, accessible count legend. Illustrative distributions never claim impact coordinates.
- Members default to all historical records. One unchecked Active members only checkbox. Positive result within the snapshot's last 12 months defines active; future results and zero-score registrations do not qualify. Removed directory round filtering and fixed incomplete filter defaults.
- Matching transparent male, female and neutral archer avatars shared by directory, results and profiles. A claimed account's existing private uploaded image overrides its default wherever that owner views their member identity.
- Restored the three confirmed upcoming source shoots, with original IDs, titles, dates and source URLs. Duplicate checks use source key, URL and date/title. No scores, attendance or registrations inferred. No invented start time. Result coverage remains the actual snapshot date.
- Scorecard buttons use icon plus Scorecard. Archer's Diary links use an accessible icon-only control.
- Additional Full day scorecard option loads all scorecards for the selected member/event. Recorded total, arrow count, mean, combined target distribution and frequency columns. Existing card/table/end target views remain. Duplicate end IDs are excluded; M=0, X=10, blanks and unknowns are excluded.
- Milestone counts are unique members, including records lacking a division. Count buttons jump to the earned-members panel. Public provisional labels and evidence panels removed; source evidence retained unchanged.
- Runtime calculations supplement existing evidence for 42 catalogue rules: lifetime shoots, distinct attended years, four seasons, yearly/monthly participation, return gaps, recorded arrows, arrows per event/year, weekly/monthly attendance streaks. They recalculate on loaded results changes without overwriting stored evidence or scores.
- Database coverage moved to sidebar only. Desktop icon-rail collapse and existing mobile drawer, with accessible labels and expanded state.
- Collapsible profile sections, mobile grid and width fixes, real/default avatar beside member name, profile upload controls below claimed profile in Profile settings.
- Typed form inputs and JSON editor synchronise both ways, including explicit null values. Server column metadata determines input types. Date-times use UTC.
- Admin change preparation, before/after review, explicit review acknowledgement, final exact typed phrase, ten-minute expiry, actor ownership, stale-row detection, one-use requests and audit logging. Data Mage enforced server-side.
- Member record management entry in member profiles. Deletion lists dependent tables/counts and blocks while any dependencies remain. No automatic cascading deletion. Direct authenticated REST DELETE is blocked for all 14 database-editor tables.

## Validation

- 20 Node regression tests pass, including historical filtering, future/zero score exclusions, target colours, full-day arrow arithmetic, duplicate ends, milestone deduplication and RPC workflow.
- Database transaction tests passed for role restrictions, unreviewed changes, incorrect typed phrase, insert, update, delete and linked-member deletion blocking. Test writes were rolled back.
- Upcoming source cross-reference found exactly three records and zero existing matches before restoration. Source swfa tables were read only.
- No member/result/scorecard records were deleted or rewritten during testing.

## Assumptions and remaining decisions

- Active means at least one positive event result in the 12 months ending at the imported result snapshot, not the current wall clock.
- Years milestones count distinct calendar years with attendance. Seasons use Australian meteorological seasons within a calendar year; seasonal arrow and attendance thresholds use calendar years. These derived rules retain internal calculation provenance and still need club rule validation.
- Existing avatar storage explicitly promises owner/reviewer-only access. Private avatars have not been published to other accounts. An opt-in publication setting is needed before personalised photos can be shared publicly. Defaults display consistently for everyone.
- Deleting a member with history requires controlled reassignment/resolution of relationships first. This release deliberately provides no bulk cascade that could silently erase scores or account links.
- Full-day totals describe available recorded arrows. Incomplete source expansion may differ from the official day's result total; both original result and arrow data are preserved.
- Advanced milestone rules, QBR, weighting, reconciliation and recalculation are tracked separately in DATA_INTELLIGENCE_ROADMAP.md.

## Asset mapping

| Asset | Location |
| --- | --- |
| archer-avatar-trio.png, first third | Male default identity |
| archer-avatar-trio.png, middle third | Female default identity |
| archer-avatar-trio.png, final third | Unknown/neutral default identity |
| Existing custom scorecard art | Scorecard controls |
| Existing Archer's Diary mark | Icon-only original source links |

All earlier supplied navigation/profile action artwork remains in the repository. This release adds one transparent avatar sheet; no supplied assets are discarded.
