# SWFA Rating

> Current status: the [3 December roadmap](DATA_INTELLIGENCE_ROADMAP.md) and [full implementation plan](QUIVER_FULL_IMPLEMENTATION_PLAN.md) supersede historical rollout/completion claims below. Source updater and scoring code are merged into production; usable matching, source projections, historical enrichment and published calculation workflows still have open work.

The club weighting output is a new derived field, **SWFA Rating** (`swfa_rating`). It does not update the recorded score, the Archer's Diary rating, %GMB, classification or source arrows.

In the current preview, the user explicitly selects the starting metric, assigns weightings and chooses how overlapping rules combine. No starting metric, coefficient or official classification policy is silently activated. The preview formula is selected source value multiplied by the resolved club factor. Confirmation of the final club formula and publication policy remains separate from naming the new field.

Each preview result retains its source row and adds `swfa_rating`, `swfa_rating_base_metric` and `swfa_rating_status`. The applied factor, matching rules and explanation remain available. Source invalid-score flags exclude results. Preview drafts specify `output_field: swfa_rating`; another target field is rejected. Nothing is persisted into existing result columns by this change.

## Claude source-updater work

Reviewed on 30 November 2026: [PR #20](https://github.com/Jesi-Jemison/Quiver/pull/20), branch `feat/source-updater`, head `bdf7fca6d5d8211f81731e006d1e36e624b1b72b`. It is four commits ahead of the common main baseline and is separate from the lab/scoring preview in PR #21. The source-updater documentation states its new migration has not been applied to production.

The branch provides read/check and reviewed-apply steps, results/session headings, source ratings and %GMB, scorecard stages and arrows, split target faces, registrations, provisional-member review notices and source/manual League versus Non League fields.

Its data is relevant input evidence for SWFA Rating:

| Evidence | Source-updater contract | Scoring treatment |
| --- | --- | --- |
| Score, rating, %GMB | Original result fields | Keep as independent source values |
| Club division | `quiver_result_source_details.competition_division` | Keep separate from equipment bow type |
| Invalid score flag | `quiver_result_source_details.flagged_invalid` | Exclude from eligible rating preview |
| Distance and target face | `quiver_scorecard_stages` | Preserve each stage; no flattening repeated distances |
| League status | `quiver_event_source_details.shoot_type` | Preserve Data Mage overrides |

This change does not merge, overwrite or execute Claude's updater. Integration must reconcile the two branches' league-status ownership and join stage-level evidence without multiplying result rows. The SWFA Rating field remains a separate derived output after that integration.
