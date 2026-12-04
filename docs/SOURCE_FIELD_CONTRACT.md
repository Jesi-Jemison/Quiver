# Source enrichment field contract

All facts retain the event-time source and stable Quiver IDs. Archery Australia numbers are not inferred from Quiver's generated IDs.

| Field | Source | Storage | Missing treatment |
| --- | --- | --- | --- |
| Bow Type | Results table Division | results.division | No guessed equipment |
| Competition Division | Heading above each table | result_source_details.competition_division | Preserve ALL DIV and historical labels; absent heading stays absent |
| Class / Gender | Results row | results.class_name / gender | Preserve event-time values |
| Round | Results row; scorecard cross-check | results.round_name; stages.round_name | Differences held for review |
| Distance | Ordered scorecard stage | stages.distance_m | No round-name inference |
| Target type / diameter / variant | Stage heading such as WA 122cm | stages.target_type / target_face_cm / target_face_variant plus target_face_raw | Preserve repeated-distance stages and original wording |
| Actual shooting points / adjusted total / handicap / allowance / handicap change | Explicit Actual, Total, Handicap, Allowed and Change columns | result_source_details.source_actual_score / source_adjusted_total / source_handicap / source_allowance / source_handicap_change; recorded_score_kind | Preserve the existing recorded score; never use an adjusted total as actual shooting performance |
| Average / source Rating / %GMB | Explicit results columns | results.average / rating / gmb_percent | Blank is null; observed zero remains zero |
| Native Classification | Explicit results Classification | results.classification | Label is not proof of an award issued |
| Effective event type | Event title policy: “non-league” / “non league” means Non League; otherwise League default; explicit manual event-list choice wins | `quiver_event_source_details.shoot_type` plus source/manual provenance | Raw captured `source_shoot_type` stays separate; manual choice survives source refresh |
| Native rank | Explicit Place / Rank / Position column only | result_source_details.source_rank / source_rank_scope | Alphabetical position is never a placing |
| Award evidence | Separate published award history | Dedicated source award evidence, where available | Source identity and award scope must be verified separately |
| Provenance | Raw HTML, URL, SHA-256, capture time, parser | Private source archive and audit | Archive before enriching; never put captures in Git |

Historical enrichment is additive. It requires exact canonical scorecard identity plus unchanged event, recorded score, round and Bow Type. Existing non-empty native fields are retained and differences reported for review. Structured stage enrichment preserves existing cards and every stored arrow. The stage-presence count does not certify complete arrow opportunities or eligibility.

Observed round and target/distance catalogues are available through the staff Data Coverage page. They are not official round definitions. The private award evidence grain is source member + source category + original row/links; issuance date/year/checkbox state and event matching are retained independently. Source record history is not a new Quiver club record or milestone publication.