# Quiver current status

Checked 13 December 2026, Australia/Sydney. This index supersedes conflicting dated checkpoints. [Production](https://swfa.jesicat.online) | [Roadmap](DATA_INTELLIGENCE_ROADMAP.md) | [Handover](HANDOVER.md).

## Repository and release reconciliation

- No open PRs remain. The reconciliation records merged in #83 (`728328c`). Removed the merged `phase3-schema` and `docs/reconcile-20261213` branches after verifying their work; the branch list now contains only `main`. The application baseline `32cf93f` had a successful Vercel deployment.
- The previously held bounded calculations/reviews branch merged in #76. #61 is closed and superseded, not an outstanding merge blocker.
- Access boundary #75 is merged and its production migration is installed. Anonymous SELECT on members, results, scorecards and ends is false. Anonymous usage of the new private schema is false. Actual Member/Organiser journeys and remaining #54 acceptance criteria still need verification; only two Data Mage role rows currently exist.
- Pipeline capture, anonymised fixtures, parser and schema/lifecycle work #78-82 are merged. The schema migration is installed, but merged pure lifecycle logic is not a running ingestion service.

## Production archive and additive pipeline copy

| Measure | Existing archive | New private pipeline |
| --- | ---: | ---: |
| Members | 217 | 217 |
| Events | 378 | 378 |
| Results / entries | 5,046 | 5,046 |
| Scorecards | 5,005 | 5,005 |
| Stages | 12,543 | 12,543 |
| Ends | 75,456 | 75,456 |

The new schema was empty at inspection. Executed the already-installed `quiver.migrate_from_public()` and `quiver.migrate_cards_from_public()` in a transaction that rejected any nonzero `quiver.reconcile()` difference before commit. All 65 year/measure groups matched. Separate checks found zero result score/rating/classification differences, zero stage source-total/distance/face differences, zero end mark/score differences and zero unlinked scorecards. A second invocation inserted zero rows. Existing public source records were not rewritten.

This is a verified archive copy, not a website cutover or continuous synchronisation. The migration functions use insert-on-conflict-do-nothing, so replay alone does not propagate later corrections. The new schema must stay private until correction handling, source provenance, stable identity, reviewed writes and consumer acceptance are complete.

## Work remaining, in execution order

| Priority | Work | Evidence / next completion criterion |
| --- | --- | --- |
| 1 | Connect captured pages to the rebuilt pipeline | 52 private captures; zero capture parse records and zero pipeline runs. Connect parser + lifecycle + authenticated transactional persistence; retain capture/version provenance and correct existing entries without duplicates. Prove unchanged replay, corrections, refused/shell pages and ambiguous identities. |
| 1 | Finish scorecard pipeline and historical infill | Use the 34 real anonymised scorecard fixtures; prove stage/end semantics, notes, incomplete cards and unknown layouts before infill. Results-only historical imports do not prove complete scorecard coverage. |
| 1 | Run and adopt bounded calculations (#55, Q03/Q28) | 10,178 legacy queued notifications; zero attendance runs/publications and zero derived versions at this checkpoint. Run through normal automation Data Mage sign-in, resume the same bounded run, review differences, publish attendance only and wire authorised consumers. Preserve unsupported legacy jobs. |
| 1 | Complete access and real-role acceptance (#54) | Backend boundary is released. Verify public, unlinked/linked Member, Organiser and Data Mage UI/API/export paths, Refresh now and event-type control; finish organiser comparison requirements. No real Member/Organiser acceptance claimed. |
| 2 | Period metrics and annual observed tenure (#55/#53) | Calendar-year/YTD/rolling-12-month contracts, positive attendance denominators and historical cutoffs; consume adopted versioned data. |
| 2 | Native metrics, independent rating and club ranking (#58/#59) | RGB/promotion preview functions are merged but unwired. Verify independent rating parity, cohorts, thresholds and source evidence before production; annual awards stay preview until club adoption. |
| 2 | Remaining source review and operational acceptance | Refresh current issue counts; do not reuse 6/7 December counts as live. Resolve evidence-backed award identities/layouts/notes, complete staff XLSX acceptance, SMTP/profile/mobile checks and League-default review. |
| 3 | Target allocation, paid practice and weather (#56/#57/#60) | Existing requirements remain open. Preserve separate booking/payment/attendance states; validate range and club policy, payee details and venue evidence before activation. |
| 3 | Retire legacy private source repository | Verify archive recovery and compare its five old PRs before retirement. This is a separate repository; no deletion or legacy deployment was performed. |

## Validation and limits

155/155 Node tests passed on inspected main. The latest source-updater CI for #82 succeeded (run 49049109185), covering the migration chain, SQL regressions and importer E2E. Production copy and acceptance checks above ran against the dedicated Quiver project. No new migration, derived publication, automatic promotion, new awards or website data-source cutover was performed in this reconciliation.

Normal automation Data Mage credentials are held in GitHub Actions secrets, not in this checkout. Database-admin access was used only for the additive archive copy and explicit verification; no user session was impersonated to bypass reviewed calculation publication.

