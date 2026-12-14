// Entry lifecycle for the rebuilt pipeline: an entry is one archer in one results table, and each capture of the
// page is a dated observation of it. entered -> scored -> corrected (or withdrawn). Pure functions: no I/O.
//
// Pre-event pages list names with zero scores. They must create "entered" entries, never attendance
// and never no-shows; the same entries pick up scores when later captures arrive.

export const ENTRY_STATES = ['entered', 'scored', 'zero_after_event', 'corrected', 'withdrawn'];
const DAY = 86_400_000;
const ZERO_AFTER_DAYS = 3;

const day = d => Date.parse(`${String(d).slice(0, 10)}T00:00:00Z`);
export const countsAsAttended = state => state === 'scored' || state === 'corrected';

/** Archer's Diary scorecard links carry an entry id: aid. It identifies an entry, never a person. */
export function sourceAid(url) {
  try { return new URL(url, 'https://archersdiary.com').searchParams.get('aid') || null; } catch { return null; }
}
const norm = s => String(s ?? '').toLowerCase().replace(/\s+/g, ' ').trim();
/** Stable key: the scorecard aid when present, otherwise a fingerprint within the round. */
export const fingerprint = row => `fp:${norm(row.archer)}|${norm(row.division)}|${norm(row.round)}|${norm(row.ageClass)}`;
export function entryKey(row) {
  const aid = sourceAid(row.scorecardUrl);
  return aid ? `aid:${aid}` : fingerprint(row);
}

export function hasScore(row) {
  return (Number(row.total) || 0) > 0 || (row.stages ?? []).some(s => (Number(s.score) || 0) > 0);
}

/** State evidence for one parsed row at one capture date. */
export function classifyState(row, { eventDate, capturedOn }) {
  if (hasScore(row)) return 'scored';
  const since = (day(capturedOn) - day(eventDate)) / DAY;
  return since >= ZERO_AFTER_DAYS ? 'zero_after_event' : 'entered';
}

const nativeFacts = row => JSON.stringify({
  total:row?.total ?? null, actual:row?.actual ?? null, average:row?.average ?? null,
  rating:row?.rating ?? null, percentGmb:row?.percentGmb ?? null,
  classification:row?.classification ?? null, handicap:row?.handicap ?? null,
  allowed:row?.allowed ?? null, flaggedInvalid:row?.flaggedInvalid ?? null,
  stages:(row?.stages ?? []).map(s => [s.index ?? null,s.score ?? null,s.distance ?? null,s.average ?? null])
});
const same = (a,b) => nativeFacts(a) === nativeFacts(b);

/**
 * existing: [{ key, state, row }] currently stored for ONE results table.
 * parsed:   rows from parseResultsPage for that table.
 * Returns the changes to write and anything a human must look at. Never guesses silently.
 */
export function reconcileEntries(existing, parsed, { eventDate, capturedOn, shell = false }) {
  const ops = [], review = [];
  if (shell || !parsed.length) return { ops, review: shell ? [{ code: 'shell_page', detail: 'No results table; earlier entries kept.' }] : review };
  const byKey = new Map(existing.map(e => [e.key, e]));
  const seen = new Set();
  for (const row of parsed) {
    const wanted = entryKey(row);
    // Names appear before scorecards do: an entry first stored by fingerprint adopts its aid when one appears.
    const prior = byKey.get(wanted) ?? byKey.get(fingerprint(row));
    const key = prior?.key ?? wanted;
    if (seen.has(key)) { review.push({ code: 'duplicate_entry', key, detail: 'Two rows share one entry key.' }); continue; }
    seen.add(key);
    const state = classifyState(row, { eventDate, capturedOn });
    if (!prior) { ops.push({ op: 'insert', key, state, row }); continue; }
    const adopt = key !== wanted ? { adoptKey: wanted } : {};
    if (prior.state === 'withdrawn') { ops.push({ op: 'state', key, state, row, reason: 'reappeared', ...adopt }); continue; }
    if (hasScore(prior.row) && !hasScore(row)) {
      review.push({ code: 'score_removed', key, detail: 'A stored score is now zero or blank on the page.' });
      continue;
    }
    if (hasScore(prior.row) && hasScore(row) && !same(prior.row, row)) ops.push({ op: 'state', key, state: 'corrected', row, reason: 'values changed', ...adopt });
    else if (prior.state !== state && !(prior.state === 'corrected' && state === 'scored' && same(prior.row, row))) ops.push({ op: 'state', key, state, row, reason: 'state changed', ...adopt });
  }
  for (const e of existing) if (!seen.has(e.key) && e.state !== 'withdrawn') ops.push({ op: 'state', key: e.key, state: 'withdrawn', row: e.row, reason: 'absent from a non-empty page' });
  return { ops, review };
}
