// Decide what kind of thing an Archer's Diary listing is before importing it.
// Not every listing is a shoot: some are notices (AGM, working bee, range closed,
// "no shoot this week"), some are cancelled, and upcoming events only have a register.

export const CLASSIFIER_VERSION = 'quiver-classify-1';

const NOTICE = /\b(notice|agm|annual general meeting|meeting|working bee|range (?:closed|maintenance)|no shoot|closed|reminder|information|info session|social|bbq|presentation (?:day|night)|come and try|open day)\b/i;
const CANCELLED = /\b(cancel+ed|postponed|abandoned)\b/i;

/**
 * @param {{title:string, date?:string, entrants?:number, resultRows?:number, scoredRows?:number, reviewTables?:number}} listing
 * @param {string} today ISO date (Sydney)
 * @returns {{kind:'shoot'|'notice'|'cancelled', status:'upcoming'|'registered'|'in_progress'|'results_published'|'no_results'|'needs_review', reason:string}}
 */
export function classifyListing(listing, today) {
  const title = listing.title ?? '';
  const resultRows = listing.resultRows ?? 0;
  const scoredRows = listing.scoredRows ?? 0;
  if (CANCELLED.test(title)) return { kind: 'cancelled', status: 'no_results', reason: 'title says cancelled/postponed' };
  if (NOTICE.test(title) && resultRows === 0 && !(listing.entrants > 0)) {
    return { kind: 'notice', status: 'no_results', reason: 'notice-style title with no entrants or results' };
  }
  if (listing.reviewTables > 0 && resultRows === 0) return { kind: 'shoot', status: 'needs_review', reason: 'result tables in an unknown layout' };
  if (scoredRows > 0) {
    const status = scoredRows < resultRows ? 'in_progress' : 'results_published';
    return { kind: 'shoot', status, reason: `${scoredRows} of ${resultRows} rows have scores` };
  }
  if (resultRows > 0) return { kind: 'shoot', status: 'registered', reason: 'result rows with no scores yet (pre-event snapshot)' };
  if (listing.entrants > 0) return { kind: 'shoot', status: 'registered', reason: `${listing.entrants} registered` };
  if (listing.date && listing.date > today) return { kind: 'shoot', status: 'upcoming', reason: 'future date, nobody registered yet' };
  return { kind: 'shoot', status: 'no_results', reason: 'past date with no results or entrants' };
}
