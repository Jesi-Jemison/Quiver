# Club scoring preview

This iteration replaces the standalone lab demonstration with a scoring preview inside the existing Quiver shell. Open `/?labDemo=1&labView=lab-rules` on the feature deployment. The former `/lab-preview` route redirects there.

The original dashboard, navigation and sign-in remain in place. Demo mode passes fictional shooting history and an in-memory draft store only to the new scoring workspace. It does not change the real user's account, role, session or database access. Existing sections continue to use their normal permissions. The preview banner distinguishes sample scoring data from the original dashboard.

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
