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

## Continuation and blockers

- Two implementation continuations are scheduled for 14:04 and 15:04 Sydney on 13 December, with current-main discovery and blocker reporting.
- The local Windows sandbox rejects process creation because its permission profile contains an invalid Unix path. Implementation/tests use an isolated Vercel sandbox instead; this is an execution-environment blocker, not a request for credentials.
- Real Member/Organiser browser acceptance still requires appropriate authorised accounts. Do not create production role grants merely to satisfy a test.
- Target allocation needs club range constraints; payment activation needs verified club payee/fees; weather needs verified venue coordinates; sporting policy choices and independent Rating parity remain unresolved. Implement provisional/draft workflows where possible; do not activate guesses.
