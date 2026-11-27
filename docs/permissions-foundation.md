# Quiver permissions foundation

This branch starts the role foundation for the SWFA Quiver app.

## Current verified state

- Live repository: `Jesi-Jemison/Quiver`, production branch `main`.
- The auth migration currently has a `quiver_admins` allowlist and `quiver_is_admin()`; the browser also reads the Supabase session and existing admin state.
- The current database policies intentionally allow public reads of member, result, event and scorecard snapshot data, as recorded in repository guidance.
- The handover says Jesi's confirmed Auth account is not yet verified in `quiver_admins`, and the request to grant record-edit access is pending. This branch does not assign a Data Mage.

## Branch changes

The new migration creates an authoritative role table, defaults new Auth users to Member, maps existing allowlisted admins to Organizer without changing their current access, adds Data Mage-only role assignment with final-Data-Mage protection, and records role changes in an audit table.

This is a foundation, not the full permission rollout. It does not yet make member records private, implement account suspension or purge, or provide the Data Mage user-management screen. Those require the remaining authorization policies, server-side route checks, UI work, and a reviewed production migration plan. Existing public-read behaviour is not silently changed in this branch.

## Design work underway

- Scorecards are no longer in the sidebar and are opened from event detail.
- Event detail now lists its stored scorecards alongside the event results.
- Scorecard target mode uses score values placed on scoring rings as an illustration. It must be clearly described as illustrative because Quiver stores scores and marks, not hit coordinates.
- Membership chart now counts active archers at yearly points.
- Arrow distribution filters are being added for year, division and class; choosing a filter loads expanded arrow rows once and counts verified marks only.
- Event cards use compact registration and attendance icons, with a key and text labels for Results and Scorecards.

## Approval and rollout boundary

Do not apply the migration to production, grant Jesi Data Mage, alter current public-read policies, or deploy until the complete role/RLS design and migration effects have been reviewed. The first Data Mage assignment must use Jesi's verified Auth UUID after explicit approval. A direct SQL bootstrap statement should not be added to deployment automation.
