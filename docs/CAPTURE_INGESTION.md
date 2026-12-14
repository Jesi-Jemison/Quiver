# Private capture ingestion and calculation continuation

13 December 2026. This is the release runbook for the capture/parser connection, not a website data-source cutover.

## Capture and correction flow

The Private capture ingestion workflow follows successful main Source import runs and can also be dispatched for explicit historical event IDs. It serialises with the existing source importer, rechecks two recent shoots, captures up to 100 scorecards per shoot and parses at most 500 pending observations per invocation. A parse-only dispatch consumes the existing private archive without contacting Archer's Diary. If more observations remain, rerun; successful observations are not repeated.

Raw HTML stays in the private quiver-captures bucket. Uploads are content-addressed and do not overwrite existing bytes. A fetch timestamp records repeated content, including an A-to-B-to-A reversion. The worker validates SHA256 and byte size before parsing, uses the existing results and scorecard parsers and stores the full parsed document in Data Mage-only quiver_capture_observations. It never prints names, raw pages, source cells or private errors. Rejected/shell pages and changed parsed documents create private review items. Concurrent/stale fetches and inconsistent same-version replay are rejected; updated parser logic requires a new version.

Original public source facts, migrated private baseline rows, manual identities and website reads are preserved. The observation history is connected; accepted corrections into the new canonical entry/stage/arrow projections, refreshed identity matching and a reviewed consumer cutover remain separate acceptance work. Historical event dispatch fills captured/parser evidence, not permission to guess missing data or sporting rules.

All 18 real results and 34 real scorecard fixtures are exercised by the parser adapter. The lifecycle calculator now compares rating, %GMB, actual/allowed totals, classification and stage details as well as the headline total, preserving null versus zero.

## Bounded attendance workflow

The Bounded attendance calculations workflow now accepts a run ID so interrupted work resumes the same run. Stage up to 1,000 individually bounded tasks (650 by default), then inspect its final status. Staging does not publish. The review action requires a complete current run and prints only aggregate differences plus a SHA256 digest of the private evidence. Inspect that evidence through authorised database access. Publish requires that exact digest; a changed source revision or changed review refuses publication. The database verifies normal Data Mage identity and performs atomic attendance publication.

Attendance publication does not implement the remaining reconciliation, milestone, weighted-rating, ranking or longitudinal adapters. Unsupported legacy jobs must stay queued. UI/export adoption is separate from creating a publication.

## Release and continuation - 14 December 2026

The production capture migration was applied through the authorised Quiver SQL editor after connector confirmations expired. Independent readback verified the observation table, timestamp column, three functions, enabled RLS, Data Mage checks and no anonymous table/worker access. Migration history records 202612130002. Baseline-v2 attendance functions are also installed; this is not a publication or consumer-adoption claim.

A push changing this workflow on main performs a bounded parse-only pass through the normal automation Data Mage credentials. It fetches no new source pages. Subsequent successful main source imports trigger the two-shoot capture/parse flow. Manual historical capture remains bounded to 20 explicit events and 100 cards per event. Review the actual workflow counts before claiming ingestion or infill completion.

Both earlier scheduled continuations failed; no new schedules were created. Real Member/Organiser acceptance, canonical correction adoption, historical scorecard completeness, remaining metric families and policy-dependent activation remain separate work. Target allocation needs verified range constraints, payment activation needs club payee/fees, weather needs verified venue coordinates and sporting awards need adopted rules.
