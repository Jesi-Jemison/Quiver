# Custom icon implementation review

Preview branch: `codex/icon-collection-review-20261127`

## Scope and assumptions

- Reviewed all 35 UI PNG uploads visually before modifying the interface; confirmed all loaded in the isolated review gallery.
- `Register Button.png` is treated as the requested SWFA Register Button.
- Home artwork keeps the existing Overview destination and accessible name.
- SWFA day-of-shoot sign-in and Quiver account authentication are distinct. Both existing destinations/handlers are preserved.
- Scorecards remain opened through the parent event. No new sidebar route is added.
- Original PNGs are unchanged: no recolouring, cropping, background removal, conversion or non-uniform stretching. Shared contain boxes preserve proportions. Home scales equally in both axes to compensate for its larger transparent inset.
- All existing role gates remain. Alternatives are retained in the repository and gallery rather than duplicated in the interface.
- Existing milestone badge assignments and all database/authentication mutation code are unchanged.
- Removed one identical duplicate `eventCardIconKey` declaration already present in main because it blocked JavaScript module startup.
- Preview uses the same existing public Supabase connection, scoped to this preview branch. No database records or access policies were changed.

## Asset mapping

| Original asset in ui-icons | Placement / decision |
| --- | --- |
| Active Members Archery Button-1.png | Unused alternative. Active membership remains a summary statistic; no new filter action is introduced. |
| Archers with a bright green check-12.png | Overview: active membership summary icon. |
| Archery bow portal sign-in-3.png | Unused alternative account sign-in icon. |
| Calendar Button.png | Sidebar: Calendar navigation. |
| Connected green database stack-10.png | Sidebar and heading: Database (Data Mage access retained). |
| Data Coverage Button.png | Sidebar: Data coverage (existing access retained). |
| Events Button.png | Sidebar: Events. |
| Forest green archery scorecard-1.png | Unused high-resolution alternative to the compact scorecards.png. |
| Forest green embossed back button-2.png | Topbar: existing Back control. |
| Forest-green sign out button-7.png | Sidebar: existing Quiver account sign-out control. |
| Forest-green sign-in button with doorway icon-3.png | Topbar: existing Quiver account sign-in/sign-up opener. |
| Friendly Green Data Wizard Icon-4.png | Unused high-resolution alternative to data_mage.png. |
| Friendly archer trio-6.png | Unused high-resolution alternative to members.png. |
| Glossy Archery Event Ticket Icon-4.png | Registered counts and legend in event cards/tables. Existing archery arrow remains Attended. |
| Glossy Archery Registration Clipboard-1.png | Account dialog: Create an account heading. |
| Glossy Forest Archer Profile-5.png | Sidebar and heading: Archer Profile. |
| Glossy Forest Archer Sign-In Badge-2.png | Account dialog: Join Quiver heading. |
| Glossy Forest Green Home Button-5.png | Sidebar: existing Overview navigation (Home artwork). |
| Glossy archery calendar icon-9.png | Calendar page heading. |
| Glossy archery target with event pennant-3.png | Events/Overview headings and lifetime attended shoots summary. |
| Glossy forest leaf login icon-2.png | Unused alternative SWFA sign-in icon. |
| Glossy forest-green Save button-6.png | Database editor: existing Save to database submit control; text retains database context. |
| Glossy forest-green embossed refresh button-4.png | Database toolbar: existing Refresh rows control. |
| Glossy green coverage target-11.png | Data coverage heading and overall arrow accuracy summary. |
| Glossy recurve bow question badge-8.png | Bow division icon fallback for an unrecognised/unspecified division. |
| Golden target achievement emblem-7.png | Milestones page heading; existing earned milestone artwork is unchanged. |
| Members Button.png | Sidebar: Members (existing access retained). |
| Milestones Button.png | Sidebar: Milestones (existing access retained). |
| Register Button.png | Archer Profile: existing Archer's Diary enrolment link. This is the supplied SWFA register asset. |
| SWFA Sign In Button.png | Archer Profile: existing SWFA day-of-shoot Google Form sign-in link. |
| Scorecards Button.png | Event archive cards: existing View scorecards action; still opens the parent event. |
| data_mage.png | Sidebar and heading: Data Mage. |
| members.png | Members page heading and all-time membership summary. |
| scorecards.png | Event detail: Scorecards section heading. |
| swfa_sign_in.png | Unused compact alternative SWFA sign-in icon. |

## Validation

- Browser-tested on the deployed preview with existing public snapshot data.
- Overview, Events, Calendar, event detail, View scorecards, Open scorecard, and Back navigation work.
- Tested account dialog opening/closing and retained email/password inputs; no sign-in or sign-up was submitted.
- Desktop, 390 px mobile and 768 px tablet checked. Mobile menu works. Checked mobile/tablet page width: no page-level horizontal overflow; existing wide tables/calendar scroll within their own containers.
- Existing theme toggle works. Added readable heading/menu colours in dark mode for the affected markup.
- Checked page image elements for broken loaded assets: none found in tested views. All 35 originals loaded in the asset gallery.
- Selected navigation exposes aria-current=page; image controls have accessible names and focus-visible outlines.
- Archer Profile action specimens are available at /icon-review for direct button/link review without changing account permissions.
- Members, Milestones, Coverage, Archer Profile, Data Mage, Database, Save and Sign Out cannot be fully exercised without an existing signed-in account with the appropriate role. They need a signed-in visual review before approval. No write controls were submitted.
- Local shell validation became unavailable due to the Windows execution environment; no local test/build pass is claimed. The deployed module loads and the tested browser interactions above passed.

## Outstanding design decisions

- Seven unused alternative assets are retained, listed above.
- Supplied originals are large (many are 1-2 MB). Responsive display sizes and lazy decoding/loading are used; smaller derived WebP/PNG files can be a separately approved optimisation.
- The missing standalone custom arrow is not inferred from other artwork: Attended keeps the existing archery arrow while Registered uses the supplied ticket.
- Production release and merge remain pending user approval.

## Navigation rebuild after review

Replaced all nine sidebar controls with native buttons containing separate icon images and live text. Every row shares a 38 px icon slot, 56 px minimum height, padding, text alignment, and a single styled button background. Full button PNGs are no longer displayed in sidebar tabs, so baked-in text, differing transparent margins, and double button outlines cannot affect alignment.

Home uses a new small vector cottage icon. Events, Calendar, Members, Milestones, Coverage, Archer Profile, Data Mage and Database reuse the supplied standalone artwork. Existing element IDs, data-view destinations, account visibility rules and aria-current selection remain unchanged. Full button artwork is still retained in the asset gallery and in the original profile/action locations.

This supersedes the sidebar placement decisions and Home scaling note above. Labelled navigation PNGs are now retained alternatives. The Home icon is code-based vector artwork with the existing forest, lime, cream and red palette.
