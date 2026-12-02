# Club scoring preview

This iteration replaces the standalone lab demonstration with a scoring preview inside the existing Quiver shell. Open `/?labDemo=1&labView=lab-rules` on the feature deployment. The former `/lab-preview` route redirects there.

The original dashboard shell and browsing routes remain in place. Explicit demo mode loads a complete fictional snapshot before any database configuration or authentication request. It exposes sample organiser browsing, while admin/database writes remain unavailable. Six fictional members, six events, 36 cards and 540 reconciled ends allow Home, Members, Events, Calendar, scorecards and the scoring tools to be explored together. Demo permissions are local UI fixtures with no credentials or backend. Normal mode and real accounts keep their existing permission checks. The banner labels every screen as sample data; it does not connect to production.

## Weightings

- Choose a plan name, dates and starting measure.
- Add an age class, bow type, club division, distance or target face rule. Existing values are suggested; a future group can also be typed.
- Enter the multiplier explicitly. No weighting values are seeded or activated.
- Choose whether overlapping rules use the largest multiplier or multiply together.
- Preview original score, multiplier, proposed score, difference and a per-result explanation. Source rows are never mutated.
- Save and reopen an immutable draft using ordinary fields, without JSON entry. A short reason and club reference are required to save.
- Existing verified bow/club-division mappings are reused when available. Missing distance/face observations are not inferred; a rule for such a group will have no matches until evidence is available.

Recorded scores remain tied to their rounds; the screen does not call a weighted score an official classification or publish a cross-round ranking. Rating previews require verified rating evidence. Invalid, partial or missing measures stay excluded. Draft saving never activates standings.

## Club points

The separate Club points form has fields for attendance, first/second/third, most improved, minimum earlier history, calendar-month window, competition groups and ties. It previews the points breakdown per archer/shoot and saves a private draft. It replaces the previous JSON policy form.

## Verification

The Node suite contains 72 passing tests, including new weighting arithmetic, rule overlap, unchanged source scores, date/group matching, invalid inputs, rating evidence and isolated demo state. Source syntax checks are run before publishing. Browser interaction checks are recorded in the handoff where available. Existing hosted-save and official-rule activation gates from `IMPORT_LAB_PILOT.md` remain.

Browser verification: the integrated preview loaded with the original sidebar; adding a 60+ rule with multiplier 1.10 changed six sample results for one archer (544 to 598.4 in the latest shoot). Saving a draft showed confirmation and the saved draft card. The existing Members page then loaded all six fictional archers.
