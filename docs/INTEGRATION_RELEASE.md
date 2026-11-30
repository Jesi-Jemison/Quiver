# Source updater and SWFA Rating integration

The source updater and staff scoring workspace share the existing dashboard. Weightings calculate a separate preview `swfa_rating`, preserving source scores, ratings and %GMB. No weighting coefficients are seeded or activated.

Claude’s source updater history is preserved through the integration merge. Ordered scorecard stages, competition divisions and invalid-score flags feed the staff rating inputs. `quiver_event_source_details.shoot_type` is the single League authority. Data Mage can review overrides in Database.

Raw source-detail tables and upcoming registrations are private to Data Mage. Organisers receive the selected weighting inputs through a role-checked RPC. Anonymous users cannot execute it or read the raw source tables.

Validation: 93 Node tests pass. The full migration chain and intelligence, guarded-admin, lab, source-updater and SWFA Rating SQL regressions pass on disposable PostgreSQL 16. CI requires these checks.

The Source updater workflow can check a supplied Archer’s Diary results URL without publishing member-data artifacts. Reports are temporary and deleted when the job finishes. Applying remains a separately reviewed Data Mage operation. Source fetch failures never count as an empty successful import.

For the latest event, use the results link stored on the 29 November 2026 event. Its published headings identify it as Non League. Result import and scorecard completeness must be verified before moving the dashboard’s imported-through cutoff.
