# Source updater

Quiver's records are a workbook snapshot through 22 November 2026. Nothing refreshes them automatically. The updater works in two separate steps:

1. **Check** (`scripts/check_source_updates.mjs`) is read-only. It reads Archer's Diary for Shirewood Forest Archers, compares the source with the public Quiver tables, and saves a private proposal.
2. **Apply** (`scripts/apply_source_updates.mjs`) takes a proposal and, only after you type the confirmation it shows, writes each row through Quiver's existing reviewed Data Mage workflow (prepare → review → commit with the server-issued phrase). It uses a Data Mage sign-in token, never a service-role key.

## Run it

You need Node 20+ and nothing else. There's no npm install and no GitHub Actions minutes.

```sh
# Uses the public anon key the website already uses (never the service-role key)
export SUPABASE_URL=...  SUPABASE_ANON_KEY=...

# Who has registered for upcoming shoots (League 42, 43, Xmas Fun Shoot…)
node scripts/check_source_updates.mjs upcoming

# Find the newest results itself (no URL needed): the 3 newest shoots, newest in full
node scripts/check_source_updates.mjs latest

# What one published results page would add or change
node scripts/check_source_updates.mjs results --url "https://archersdiary.com/ViewResults.aspx?id=0a0f7cc2e-b39a-455d-8689-f1acbe6b9cdd"
```

```sh
# Apply: dry run first (lists the row changes), then for real
node scripts/apply_source_updates.mjs .private-data/source-updates/latest-upcoming.json
export QUIVER_MAGE_ACCESS_TOKEN=...   # a signed-in Data Mage's token, as for recalculate.mjs
node scripts/apply_source_updates.mjs .private-data/source-updates/latest-upcoming.json --apply
node scripts/recalculate.mjs          # refresh derived summaries after results are applied
```

- Names are hidden in the terminal unless you add `--show-names`. Full proposals, and the raw pages fetched with their SHA-256, are saved in `.private-data/source-updates/`, which Git ignores.
- `--html FILE` reads a saved page instead of fetching it. `--quiver FILE` reads a saved copy of the Quiver records instead of the API.
- Fetching is polite: about 1.1 seconds between requests, retries with backoff, and an identifying User-Agent. A routine check makes 3–4 requests.

## What it understands

| Source fact | How it's handled |
| --- | --- |
| Upcoming Events defaults to another club | It applies the Country → Archery NSW → Shirewood Forest Archers filters by ASP.NET postback, then refuses to record anything unless the page confirms Shirewood is selected. |
| Register list gives only OzBow plus "Surname, Given" | Names are compared order-insensitively, with accents and punctuation removed. There's no division or class until results are published. |
| Register links use a bare GUID; results links use `0` + the same GUID | Both reduce to the same id, so League 42's register matches the Quiver event exactly (`archers_diary_id`). If ids are missing, it falls back to date + name, then to date only (which is flagged for review). |
| Quiver rule: score 0 = registered, did not attend | Pre-shoot entrants are **not** results. They're proposed as upcoming registrations plus an `update_event_registered_count`. A results row without scores, on or before the shoot day, stays "pending" and never becomes a no-show. |
| Archers are matched to `quiver_members` | Matching uses member name, original name and every earlier recorded result name. |
| **New names** | Their results go in straight away. The archer is added as a **provisional member** (`source_kind` = `source updater (provisional)`, original source name kept) with a dashboard number from Quiver's own scheme in `prepare_snapshot.py`, skipping numbers already used. Generated numbers are dashboard ids, not club membership numbers. A **data-quality notice** goes to Data Mages on the Data coverage page, naming any similar existing members, so a misspelling can be merged. Registrations (before a shoot) never get a number; they get a notice instead. |
| Names matching more than one member | These can't be guessed. The result is held, and a notice asks a Data Mage to pick the member. |
| Data-quality notices | Every review item (new archer, ambiguous name, red/invalid scoresheet, a scorecard that disagrees with its total, a missing heading, an unmatched event, a shoot type a Data Mage overrode) becomes a private `quiver_data_quality` row. The row has a stable id, so re-running a check doesn't duplicate it. Only Data Mages can read these. |
| **League / Non League** | Read from the results headings ("SWFA 42 - Non League" → `non_league`; "League" alone → `league`; neither → not stated). Stored per event in `quiver_event_source_details` as `source_shoot_type` (what Archer's Diary says) and `shoot_type` (what Quiver uses). A Data Mage can change `shoot_type` in the Database editor. The database labels it `Data Mage`, and the updater never replaces it. Where the source later disagrees, a notice says so. Before results exist, the register title gives a first guess, which the results headings replace. Each result also keeps its table's `source_shoot_type`. |
| Results layouts vary by year (1–4 distances, an optional Actual/Handicap/Allowed block, different suffixes, many tables per page) | Columns are read by header name, never by position or width. An unknown column refuses that table with the column named, instead of guessing. |
| Notices (AGM, working bee, range closed) and cancellations | They're classified before import, so a notice isn't reported as an empty shoot. |
| Table headings: "SWFA 42 - Non League, DIV 1 - Grange - 29/11/2026" | Each table's heading is read as event title, **competition division** (`DIV 1`), round and date. The block underneath gives practice/competition times, DOS, judges, temperature, wind and notes. These go into `quiver_result_source_details`, because `quiver_results.division` is the bow type. If the heading's round disagrees with the rows, or a table has no heading, that goes to review. |
| Red scores ("scoresheet has an error or is invalid") | Flagged as `flagged_invalid` when the cell or row is styled red. Not yet confirmed against a real page's HTML. |
| Target face "WA 122cm" | Split into `target_type` = `WA` (World Archery), `target_face_cm` = `122`, and `target_face_variant` (`3 spot`, `6 ring`, `No X`), keeping the original text. New cards store this per distance in `quiver_scorecard_stages`, along with the source's 10s/X counts, which are checked against the arrows. All 74,598 existing ends get the same split through the `quiver_end_targets` view, without changing them: every face name already in Quiver splits correctly. |
| Scoresheets | The results check fetches only the scoresheets Quiver doesn't already have. It uses the scorecard parser proven on 3,005 production ends in the old dashboard. Arrow marks are kept exactly as shown (`X`, `M`, `10`…). An end is `Verified` only when all its arrows are scored and they add up to the end total Archer's Diary shows. Blanks are `Blank / incomplete`, never misses. Totals that disagree go to review. |
| Applying | Each row is checked against what the proposal expected. A stale proposal (for example, the registered count changed since the check) stops instead of overwriting. Rows already present are skipped, so applying twice is safe. Someone dropping off the register becomes `withdrawn`, never deleted. |
| Corrections and replays | Unchanged rows are `unchanged`. A changed score is `update_result` with a from → to diff. A Quiver row missing from the source goes to review and is never deleted. |

Checked against the real Quiver records (216 members, League 42 event) with a simulated register of 8 recent archers plus one fictional name. League 42 was matched by id, and all 8 archers were matched to their member numbers. The fictional archer was added as 1 provisional member, and results produced 9 inserts, 1 shoot-type row and 2 notices. Nothing was written.

## Database change (needs approval before it's applied)

`supabase/migrations/202611300002_quiver_source_updates.sql` is additive: it doesn't change any existing table or row. **It has not been applied to production.** Until it is, applying proposals stops at the first row for one of these new tables. It adds:

- `quiver_upcoming_registrations`: private (Data Mages only). Who has registered for an upcoming shoot.
- `quiver_result_source_details`: public read. Competition division, session details, the red flag and the raw source row, one per result.
- `quiver_scorecard_stages`: public read. One row per distance, with target type and face size as separate fields, plus 10s/X counts.
- `quiver_end_targets`: a public view. The target split for every existing end.
- `quiver_event_source_details`: public read. League / Non League (source value plus Data Mage-editable value), competition divisions and session headings per event.

All of them are written only through the reviewed workflow and are registered with the admin editor, keeping every existing editor key.

I checked it on a disposable local PostgreSQL 16 cluster. The full migration chain applied cleanly, Quiver's existing `intelligence-regression.sql` and `guarded-admin-regression.sql` still pass, and the new `tests/sql/source-updater-regression.sql` passes. It covers:

- registrations: saving, a new archer with no member number, withdrawal as an update, and non-Data Mages blocked
- source details and stages saved through review
- the target view's split for all four face formats
- the original target text left unchanged
- deleting a result blocked while its source details exist
- a provisional member, their result and a private notice, saved through review; non-Data Mages can't read the notice
- a shoot type recorded from the source, then changed by a Data Mage (labelled `Data Mage`), and an invalid value refused
- public reads allowed, and direct writes refused

## How we know it works, and what isn't proven yet

**Tested:**

- 23 Node tests on synthetic pages: parsing, matching, planning, scorecards, and applying through a fake of the review RPCs.
- The full migration chain plus four database regressions on a disposable PostgreSQL 16, also alongside PR #21's lab migration.
- A dry run against the real Quiver records.
- The target split, checked against every face name in production.

**Not proven yet:**

- Real Archer's Diary pages. The sites the tests use are synthetic, because archersdiary.com can't be reached from the build environment. Still unchecked on real pages: the club filter postback, the real heading text, how red scores are marked up, and the scorecard header layout.
- A real write to production. The migration isn't applied.

The first real test is a check on League 42's real results page, followed by a dry-run apply.

`.github/workflows/source-updater.yml` runs the tests on every pull request. On Saturday at 6 pm and Sunday at noon (Sydney), it does a read-only register check with names hidden and nothing uploaded. Actions minutes are free on public repositories. The live job needs the repository variables `SUPABASE_URL` and `SUPABASE_ANON_KEY` (the public anon key, never the service-role key).

## Finding the newest results (`latest`)

It opens `EventResults.aspx`, sets Country → Archery NSW → Shirewood Forest Archers → this year by postback, and refuses to continue unless the page confirms Shirewood. It takes the three newest shoots dated up to today (in early January it also reads last year). The **newest** is checked in full: scoresheets are fetched, and an event Quiver has never seen is added (same key scheme as the workbook import) with a notice. The other two are re-checked for late corrections only. Each gets its own private proposal; nothing is written until you apply one. Tested against a fake of the site's filter form. **The real page's field names are not confirmed**, so the first live run is the real test.

## Overlap with PR #21

PR #21 ("private import and club lab pilot") adds `quiver_lab_event_reviews` with league / non-league / unreviewed flags, and a private ingest queue. Both PRs apply cleanly together (tested locally), and this migration is numbered `202611300002` so the versions don't clash. Before merging both, decide which one owns League / Non League. This PR's `quiver_event_source_details.shoot_type` could feed PR #21's review, or the other way round.

## Still to do

1. **Website.** Show registrations, provisional members and shoot type to Data Mages. Public display waits on the club's decision.
2. **Schedule `latest`.** The command exists; the workflow still only runs the register check until it has been run once against the real site.
3. **Merging a provisional member** into an existing one is still a manual Database edit.
