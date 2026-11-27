# Profile and navigation follow-up

- Fixed single-element selector iteration in Member and approved Archer Profile arrow filters.
- Members count remains next to its label, now with a high-contrast badge sourced from the full club summary count.
- Members and Data Mage use the transparent standalone trio/wizard artwork throughout navigation and headings.
- Registered/Attended use simple forest/lime/cream vector ticket and arrow symbols with fixed non-shrinking slots and explicit gaps before the counts.
- Native icon/text buttons replace Back, account sign-in, profile shoot sign-in/registration, and scorecard button artwork. Destinations and existing authentication handlers are preserved.
- Selected scorecards open in a native dialog with a visible Close button, Escape/backdrop dismissal, focus restoration, loading/error states, and cards/table/target views. The originating page and member selection stay in place.
- Result filters now have visible labels and their own panel. Grouping, sorting and display controls have separate headings.
- Calendar grid fits the panel width and wraps event titles. Narrow panels use a month agenda with the same event links and RSVP actions.

Regression checks: node --test tests/ui-regression.test.mjs
The tests use synthetic member/card fixtures; they do not access production or submit writes.
Production release remains pending Jesi's approval.
