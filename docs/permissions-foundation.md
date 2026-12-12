# Quiver permissions foundation

> Historical foundation, superseded for access requirements on 6 December by [issue #54](https://github.com/Jesi-Jemison/Quiver/issues/54), [privacy findings R1-R9](DATA_PRIVACY_REVIEW_20261206.md) and the [UI capability matrix](DESIGN_UI_MOBILE_REVIEW_20261206.md). Public full member/result/scorecard histories are no longer authorised policy. Existing broad grants/policies still require coordinated remediation; this banner does not implement enforcement. Preserve Organiser all-member performance, Member basic directory/approved own profile, public safe aggregates/milestones and Data Mage-only Coverage/database administration.

This branch starts the role foundation for the SWFA Quiver app.

## Current verified state

- Live repository: `Jesi-Jemison/Quiver`, production branch `main`.
- The auth migration currently has a `quiver_admins` allowlist and `quiver_is_admin()`; the browser also reads the Supabase session and existing admin state.
- The current database policies intentionally allow public reads of member, result, event and scorecard snapshot data, as recorded in repository guidance.
- Jesi explicitly confirmed the Data Mage assignment for her verified account. The role grant is authorized but intentionally sequenced after the design preview; no user has been promoted by this branch or migration.

## Branch changes

The role migrations create an authoritative role table, default new Auth users to Member, map existing allowlisted admins to Organizer without changing their current access, add Data Mage-only role assignment with final-Data-Mage protection, and record role changes in an audit table. A later branch migration restricts claim review and milestone catalogue edits to Data Mage, creates private Archer profile metadata and per-user avatar storage, and creates public-read/Data-Mage-write storage for milestone artwork. The migration also sets the requested defaults: master milestone visibility on and profile badges off.

This is a foundation, not the full permission rollout. It does not yet make public snapshot records private, implement account suspension or purge, or provide the complete Data Mage user-management screen. Those require the remaining authorization policies, server-side route checks, UI work, and a reviewed production migration plan. Existing public-read behaviour is not silently changed in this branch.

## Design work underway

- Scorecards are no longer in the sidebar and are opened from event detail.
- Event detail now lists its stored scorecards alongside the event results.
- Scorecard target mode uses score values placed on scoring rings as an illustration. It must be clearly described as illustrative because Quiver stores scores and marks, not hit coordinates.
- Membership chart now counts active archers at yearly points.
- Arrow distribution filters are being added for year, division and class; choosing a filter loads expanded arrow rows once and counts verified marks only.
- Event cards use compact registration and attendance icons, with a key and Results/Scorecards entry points.
- Archer profile claim lookup now has a searchable member selector, and claim status copy routes requests to Data Mage review.
- The signed-in Archer Profile now has a private avatar upload surface and a path to the member stats/history view.
- The Data Mage-only panel lists requests, accepts claim decisions through an audited RPC, and assigns roles through the audited role RPC.
- The Milestones view exposes Data Mage-only visibility toggles and per-milestone image upload; uploaded artwork is saved to the public milestone-art bucket and assigned to the rule.

## Approval and rollout boundary

Do not apply the migration to production, grant Jesi Data Mage, alter current public-read policies, or deploy until the complete role/RLS design and migration effects have been reviewed. Jesi's grant is explicitly approved and should be applied only after the design preview is ready, using her verified Auth UUID. A direct SQL bootstrap statement should not be added to deployment automation. The preview may use its isolated branch build; the production migration, account promotion, and production RLS changes remain separate rollout actions.

## Member access and home query scope

- Snapshot members, events, results and scorecards remain publicly readable, as requested.
- The Members directory, Milestones workspace and Data coverage page are available in the app only to Organizer and Data Mage roles. The signed-in Member can still open their own claimed Archer Profile and history.
- Members can choose a public snapshot member record and submit a pending profile claim. Only Data Mages can approve or reject it. Role changes are also Data Mage-only.
- The landing page now calls `quiver_home_dashboard()`, which returns compact metrics and recent rows instead of downloading every dataset. Events, full member/results data, milestones and coverage are fetched when their permitted pages are opened. Arrow filters use an aggregate RPC instead of loading all 74,598 ends into the browser.
- The repository contains milestone artwork but no supplied bow PNGs on either current branch. The bow icon set still needs to be added before the requested icon integration can be considered complete.
- The API remains public for snapshot tables; the page restriction is an application access boundary, not a claim that the underlying data is private.
