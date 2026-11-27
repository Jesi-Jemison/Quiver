# Archery ranking and rules review

Reviewed 28 November 2026 for QUIVER. This is a product and data-design assessment, not an official interpretation by Archery Australia (AA), the recognised governing body (RGB), or a judge. The current primary rule source reviewed was AA Shooting Rules Version 7.2, July 2026. Preserve the original score records and have club officials resolve disputed source results.

## Main findings

1. **An official ranking is not a raw-score leaderboard.** Archer's Diary describes the AA National Ranking List (NRL) as using the highest degraded rating from an AA- or World Archery-registered event. Target/indoor ratings reduce by 2 points per 30.4 days; the page states clout ratings reduce by 5 points per 30.4 days. The screenshot supplied for this review also states that a result only reaches the official NRL after its paperwork is submitted, checked against required conditions and approved; it says this usually takes 15+ days. A raw result, an inferred rating, or an unapproved result must not be labelled an official national ranking.
2. **AA's rating algorithm is not published as a coefficient table.** AA Rule 4.2 says its rating table uses a formula developed by AA and held by the AA CEO; Schedule 4A.3 directs users to Archer's Diary (or another Board-approved calculator) for score ratings. QUIVER should store verified calculator outputs and their source/round/category, not reverse-engineer or substitute a home-grown formula and call it AA rating.
3. **Archery Australia uses “Division” for bow equipment and “Class” for age/sex or para category.** Rule 7.9 lists bow divisions (Recurve, Compound, Barebow Recurve, Barebow Compound, Longbow and Crossbow for target/indoor/field/clout); Rule 7.8 defines age, sex and para/VI classes. Rule 7.10 calls a Class + Division combination a Category. QUIVER's user-facing **Bow Type** is therefore a clearer label for the source bow division. Keep the club's separately curated **Competition Division** as an independent event/round classification; do not map a round name to it unless source evidence or a reviewed override confirms the relationship.
4. **A classification award is a rule-governed achievement, not a rank.** For outdoor target, Rule 4.2.3 requires three Schedule 9A target rounds in the calendar year, at or above the Schedule 4A.1 rating for the archer's class and bow division, with the approved rating calculator. Indoor and field have their own rules. Clout uses Schedule 4A.2 score thresholds and Schedule 12A distances. Master/GMB and elite awards have additional registered-event, arrow-count, distance/face and annual-renewal requirements. These inputs cannot be replaced by “best score” alone.
5. **High-performance categorisation is a separate decision.** AA's 2025 athlete categorisation material describes an annual, panel-assessed pathway (Podium, Podium Ready, Podium Potential, Developing, Emerging) that considers international performances, progression, technical and athlete-plan evidence, commitment, consistency and other factors. It is neither the NRL nor a club points ladder, and QUIVER must not infer or award those categories.
6. **Scoring corrections require evidence and an authorised process.** AA's scoring guide says registered tournaments/QREs use double scoring, registered results are entered arrow-by-arrow, scorecards need full archer/event details and signatures, and the written sheet is official until organisers verify electronic results. The guide routes arrow-value corrections to a judge (local club shoots to the DOS/club official); it says an arrow already removed/touched cannot be corrected and the lowest value stands. QUIVER should preserve captured raw values and record later verified corrections as separate, attributed changes.

## Ranking recommendation for QUIVER

Use two clearly separated products:

### 1. Official AA ranking reference

- Link to the live AA National Ranking List and show the retrieval date; do not silently present a stale snapshot as current.
- Where a score is displayed beside a member, label it **AA ranking-list rating** only when its exact category, event eligibility and official NRL status can be evidenced. Otherwise label it an unverified source result or omit it.
- Do not calculate AA rating from QUIVER score totals. Store the source rating/output and source URL, source event registration status, category, calculator/source version if available, and NRL approval state/date if available.
- Treat the ranking as category-specific: discipline, bow division/type, class, gender and any para/VI class. Preserve ties; do not invent tie-breaks.

### 2. Club performance board

- Default to comparable groups, not one cross-bow, cross-class total: **discipline + round/target format + Bow Type + competition Class + gender/para class**. Only combine categories when the club explicitly chooses and labels that comparison.
- For a single event, rank verified official event totals only among archers shooting the same event/round format and category. For different rounds, show separate boards. Raw totals across different arrow counts, distances, target faces or formats are not comparable.
- For a broader current-form view across varied rounds, use per-result AA/Archer's Diary ratings only when the exact rating output can be linked to its source round and category. A local leaderboard based on the public “highest degraded rating” convention may be useful, but must be labelled **QUIVER club comparison - unofficial**, state the decay cut-off date, and never claim AA approval. If the historical rating output is not available or verified, keep the result out of this board instead of manufacturing a rating.
- Show participation context alongside rank: number of eligible verified rounds, date of most recent qualifying result, and score/source coverage. A member with no eligible result is “Not ranked in this period,” not last place. Show data limitations and small cohort sizes.
- Keep personal best, season best, consistency, improvement, attendance and award/classification achievements as separate measures. They answer different questions and should not be collapsed into a weighted score without a published club-approved definition.
- If handicap competition is later added, follow the rule's own distinction: handicap is based on calculator ratings in the same discipline and bow division, with minimum eligibility and a 12-month window (or the last up-to-10 ratings when fewer than 10 exist). This is a handicap allowance for a handicap event, not an NRL rank or an interchangeable measure of raw ability.

**Recommendation:** The most defensible first release is a set of category-specific event leaderboards plus verified personal bests, season bests and trend/consistency panels. Add a cross-round current-form ranking only when QUIVER can ingest source-issued ratings with eligibility and provenance. The standard recognises distinct equipment, classes, disciplines and rounds; one universal adjusted score would hide those differences and require coefficients the club has not approved. The existing roadmap's “no invented coefficients” gate should remain in force.

## Rule-to-data implications

| Rule/source | QUIVER handling |
|---|---|
| AA Shooting Rules 7.7–7.10: discipline, class, division and category are distinct | Store discipline, source bow division/type, competition class and QUIVER competition-division correction separately. Category is a derived pair only when both source dimensions are known. |
| AA Shooting Rules 4.2 and Schedule 4A: classification thresholds depend on calculator rating, category and discipline | Keep classification evidence separate from rank. Require all qualifying rounds and annual/registered-event conditions applicable to the badge. Don't derive rating thresholds from overall score. |
| AA Shooting Rules 4.2.3–4.2.6: different target, indoor, field and clout requirements | Use rule-versioned definitions by discipline; never apply target rules to field/clout. Preserve unknown face, arrow count or registration evidence for review. |
| AA Shooting Rules 4.3: handicap ratings, eligibility and rolling window | Keep handicap outputs separate from raw and ranking values; source rating calculation, same discipline/division eligibility, event date and chosen historical ratings must be auditable. |
| AA How to Score (Version 2, July 2022) | Retain M/X and arrow-by-arrow evidence. M is zero; X scores as ten but remains a distinct mark. Blank slots are not misses. Keep written score, expansion and result-summary reconciliation visible. |
| AA Athlete Categorisation Framework Guidelines (2025) | Do not call club milestones or ranks “Podium”, “Developing” or AA athlete categories. Those are panel decisions based on wider evidence. |
| AA Officials Code of Ethics (2025) | Review workflows should be impartial, recorded, conflict-aware and respectful; corrections and ranking publication need an identifiable reviewer and source. |

## Supplied documents reviewed

The user supplied AA Shooting Rules (July 2026), How to Score (July 2022), target and clout DOS control sheets, Judge Guidebook, Field and Indoor/Target checklists, Officials Code of Ethics (2025), 2025 Athlete Categorisation Framework and Guidelines, and the Recurve/Compound National Squad Selection document. The official current rules and eligibility principles inform the recommendations above. The checklists and judge guide inform source evidence and event-procedure review, not a substitute for validating any individual disputed score. The squad selection document is cycle-specific and should not be used as a permanent club-ranking threshold.

## References

Primary and live sources, checked 28 November 2026:

1. [Archery Australia Shooting Rules, Version 7.2, July 2026](https://archery.org.au/wp-content/uploads/2026/07/SHOOTINGRULES-AA-2026-07-01.pdf), especially Rules 4.1–4.3, Schedules 4A/4B, Rules 7.7–7.10 and the discipline-specific books. Archery Australia lists Version 7.2 as current on its [Officiating Resources](https://archery.org.au/officiating-resources/) page.
2. [Archery Australia Results & Rankings](https://archery.org.au/results-rankings/) - links its National Live Ranking to Archer's Diary.
3. [Archer's Diary National Rankings](https://archersdiary.com/NationalRankings.aspx) - official AA NRL description and approval-process notice shown on the source page and in the supplied screenshot.
4. [Archer's Diary RGB Rankings](https://archersdiary.com/RGBRankings.aspx) - explicitly describes this as unofficial, including all events recorded on the system, and publishes the degraded-rating convention.
5. [Archer's Diary Rating Calculator](https://archersdiary.com/RatingCalculator.aspx) - inputs class, gender, division, round type, club, round and score; notes extra Master Bowman+ conditions and points users to AA Rule 4.2. The calculator page notes the rating formula is AA-owned/copyrighted.
6. [Archery Australia Categorisation Performance Matrix and Guidelines (2025)](https://archery.org.au/wp-content/uploads/2026/01/Archery-AUS-catergorisation-framework_Guidelines-2025.pdf) and [2025 athlete matrix](https://archery.org.au/wp-content/uploads/2025/12/Archery-Athlete-Categorisation-Framework-2025.pdf).
7. [Archery Australia How to Register for an Event](https://archery.org.au/how-to-register-for-an-event/) - explains QRE and tournament eligibility context.
8. User-supplied documents listed above; see the source titles and versions in the conversation attachments. They remain in the user's Library rather than being duplicated in this repository.

### Scope limits

- The rule book reviewed is Version 7.2 dated July 2026. Recheck AA's officiating page for a newer version before implementing or adjudicating a future rule change.
- The public national ranking page is dynamic and does not expose all internal NRL eligibility/approval records to QUIVER. Its public description does not provide the proprietary AA rating formula.
- The 2025 categorisation matrix and squad-selection document are year/cycle-specific. Confirm the current cycle criteria before using them for athlete-selection decisions.
- No assessment in this document changes results, reclassifies a member, confirms an NRL approval, or creates a ranking score.
