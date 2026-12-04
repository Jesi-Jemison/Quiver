# Replay captured event source headings

`scripts/aggregate_event_sources.mjs` reads the authoritative stored result-to-event links and private result source facts as a signed-in Data Mage. It writes a private proposal only. It does not scrape, infer from neighboring events or score data, or change scores, arrows, results or member identities. Event type follows the approved title rule: an event title containing “non-league” or “non league” is Non League; otherwise it defaults to League.

Set `SUPABASE_URL`, `SUPABASE_ANON_KEY` and `QUIVER_MAGE_ACCESS_TOKEN` in the secure execution environment. Never put their values in Git or reports.

```powershell
node scripts/aggregate_event_sources.mjs
node scripts/apply_source_updates.mjs .private-data/event-source-aggregation/proposal-TIMESTAMP.json
node scripts/apply_source_updates.mjs .private-data/event-source-aggregation/proposal-TIMESTAMP.json --apply
```

Use the exact generated proposal filename. The final command uses the existing confirmation and audited prepare/review/commit workflow. Review the counts, unknown events and evidence IDs first. Captured source classifications remain in `source_shoot_type` (including `mixed` or null). The effective `shoot_type` follows the approved title rule unless a manual override is set, so null source evidence does not leave the effective event type blank. Club DIV values come from the captured heading field, separately from result Bow Type. Events with no stored source detail are untouched. Explicit and legacy manual shoot-type choices survive, including same-as-source overrides. A concurrent event-row edit stops an existing-row replay; a newly created row is skipped rather than overwritten. Review and regenerate after any concurrent importer/source enrichment, since this client proposal does not lock source-detail reads across tables.

The proposal records each contributing result ID, heading, observed source URL and per-event coverage. Replaying the same stored facts after apply produces no event changes. No new migration or direct table write is needed.

After apply, verify applicable event counts and the public `quiver_public_source_facts` event values against the proposal; check manual override examples and export parity when the export centre exists. Do not mark source aggregation live solely because unit tests pass. Unlabelled source headings remain a source-coverage fact; the approved effective type is League by default. A manual event-list choice is stored separately and survives source refreshes. A global existing export centre is still pending.

Validation for this change: 123 Node tests passed, including seven new aggregation/apply tests. No production replay, hosted save or export parity check was performed in the local continuation session because database credentials were unavailable.
