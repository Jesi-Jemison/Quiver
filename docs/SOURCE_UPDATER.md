# Source updater (read-only, first stage)

Quiver's records are a workbook snapshot through 22 November 2026. Nothing refreshes them automatically. This stage adds a read-only checker. It reads Archer's Diary for Shirewood Forest Archers, compares the source with the public Quiver tables, and saves a proposal of what would change. **It never writes to Supabase.** Applying a proposal will be a separate step through the existing reviewed Data Mage workflow (prepare → review → typed confirmation).

## Run it

You need Node 20+ and nothing else. There's no npm install and no GitHub Actions minutes.

```sh
# Uses the public anon key the website already uses (never the service-role key)
export SUPABASE_URL=...  SUPABASE_ANON_KEY=...

# Who has registered for upcoming shoots (League 42, 43, Xmas Fun Shoot…)
node scripts/check_source_updates.mjs upcoming

# What a published results page would add or change
node scripts/check_source_updates.mjs results --url "https://archersdiary.com/ViewResults.aspx?id=0a0f7cc2e-b39a-455d-8689-f1acbe6b9cdd"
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
| Archers are matched to `quiver_members` | Matching uses member name, original name and every earlier recorded result name. No member number is ever generated: new names and ambiguous names go to review, and their results are held. |
| Results layouts vary by year (1–4 distances, an optional Actual/Handicap/Allowed block, different suffixes, many tables per page) | Columns are read by header name, never by position or width. An unknown column refuses that table with the column named, instead of guessing. |
| Notices (AGM, working bee, range closed) and cancellations | They're classified before import, so a notice isn't reported as an empty shoot. |
| Corrections and replays | Unchanged rows are `unchanged`. A changed score is `update_result` with a from → to diff. A Quiver row missing from the source goes to review and is never deleted. |

Checked against the real Quiver records (216 members, League 42 event) with a simulated register of 8 recent archers plus one fictional name: League 42 was matched by id, all 8 archers were matched to their member numbers, the fictional one was flagged as a new archer, and results produced 8 inserts plus 1 held row. Nothing was written.

## Next stages (not built yet)

1. **Apply step.** Store saved proposals as change requests, apply them through `quiver_prepare_admin_change` / `quiver_review_admin_change` / `quiver_commit_admin_change`, and let recalculation update summaries. This needs a home for upcoming registrations. Proposed additive table, private until the club decides whether pre-shoot entrants should be public:

   ```sql
   create table public.quiver_upcoming_registrations (
     event_key text not null references public.quiver_events(event_key),
     source_name text not null,             -- exactly as shown on Archer's Diary
     member_number character(6) references public.quiver_members(member_number),
     ozbow integer,
     first_seen timestamptz not null default now(),
     last_seen timestamptz not null default now(),
     withdrawn_at timestamptz,
     source_sha256 text not null,
     primary key (event_key, source_name)
   );
   ```

2. **Scorecards.** Fetch each `ViewScoresheet.aspx` link from new results and turn it into `quiver_scorecards` and `quiver_ends` (arrow_1–arrow_6, with M = 0, X = 10 kept as X, and blanks left blank). This reuses the scorecard parser already proven on the old dashboard.
3. **Schedule.** Follow the existing rule: Sunday 12:00 Sydney, checking the three latest shoots and importing only the latest. Add a Saturday check for entrants. Run it from GitHub Actions once minutes are available, and locally until then.
