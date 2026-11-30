// Compares parsed Archer's Diary pages with the current Quiver records and
// produces a proposal: what would be added or changed, and what needs a person
// to decide. Nothing here writes to the database.
//
// Quiver rules this follows (AGENTS.md):
//  - score > 0 = Attended; score 0 = Registered, did not attend; no row = no registration.
//  - So pre-shoot entrants are NOT results. They are proposed as upcoming
//    registrations, and only become results once scores are published.
//  - Never generate a member number for a new name; new archers go to review.

import { cardId, mapScorecard } from './cards.mjs';
import { classifyListing } from './classify.mjs';
import { eventGuid, sha256 } from './hash.mjs';
import { displayName, nameKey } from './names.mjs';

export const PLANNER_VERSION = 'quiver-source-plan-1';

const titleKey = t => String(t ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** Name index over member names, original names and every recorded result name. */
export function memberIndex(quiver) {
  const index = new Map();
  const add = (name, number, how) => {
    const k = nameKey(name);
    if (!k || !number) return;
    const entry = index.get(k) ?? new Map();
    if (!entry.has(number)) entry.set(number, how);
    index.set(k, entry);
  };
  for (const m of quiver.members) { add(m.name, m.member_number, 'member name'); add(m.original_name, m.member_number, 'original name'); }
  for (const r of quiver.results) add(r.member_name, r.member_number, 'earlier result name');
  return index;
}

export function matchArcher(index, members, rawName) {
  const hits = index.get(nameKey(rawName));
  if (hits?.size === 1) {
    const [[number, how]] = hits;
    return { member_number: number, match: 'known', method: how };
  }
  if (hits?.size > 1) return { member_number: null, match: 'ambiguous', candidates: [...hits.keys()] };
  // Same surname and first initial: a suggestion only, never applied automatically.
  const parts = displayName(rawName).toLowerCase().split(/\s+/);
  const similar = members.filter(m => {
    const p = String(m.name ?? '').toLowerCase().split(/\s+/);
    return p.length > 1 && parts.length > 1 && p.at(-1) === parts.at(-1) && p[0][0] === parts[0][0];
  });
  if (similar.length) return { member_number: null, match: 'new_archer', suggestions: similar.map(m => m.member_number) };
  return { member_number: null, match: 'new_archer' };
}

/** Find the Quiver event for an Archer's Diary listing. */
export function matchEvent(quiver, { sourceEventId, date, title }) {
  const guid = eventGuid(sourceEventId);
  const byId = guid && quiver.events.find(e => eventGuid(e.event_id) === guid);
  if (byId) return { event: byId, method: 'archers_diary_id' };
  const sameDay = quiver.events.filter(e => e.event_date === date);
  const sameName = sameDay.filter(e => titleKey(e.event_name) === titleKey(title));
  if (sameName.length === 1) return { event: sameName[0], method: 'date_and_name' };
  if (sameDay.length === 1) return { event: sameDay[0], method: 'date_only', review: true };
  return { event: null, method: sameDay.length ? 'ambiguous_date' : 'not_in_quiver', review: true };
}

/**
 * Upcoming Events page → registrations proposal.
 * @param previous optional earlier proposal, to report who joined or left since then.
 */
export function planUpcoming(parsed, quiver, { today, previous = null } = {}) {
  const index = memberIndex(quiver);
  const events = [];
  const review = parsed.issues.map(i => ({ code: i.code, detail: i.detail, sourceEventId: i.sourceEventId ?? null }));
  for (const listing of parsed.events) {
    const { event, method, review: needsReview } = matchEvent(quiver, listing);
    const classification = classifyListing({ title: listing.title, date: listing.date, entrants: listing.entrants.length }, today);
    const entrants = listing.entrants.map(e => ({ source_name: e.name, name: displayName(e.name), ozbow: e.ozbow,
      ...matchArcher(index, quiver.members, e.name) }));
    const before = previous?.events.find(p => p.source_event_id === listing.sourceEventId);
    const beforeNames = new Set(before?.entrants.map(e => nameKey(e.source_name)) ?? []);
    const nowNames = new Set(entrants.map(e => nameKey(e.source_name)));
    const result = {
      source_event_id: listing.sourceEventId, register_url: listing.enrolUrl, title: listing.title, date: listing.date,
      kind: classification.kind, status: classification.status,
      quiver_event_key: event?.event_key ?? null, quiver_event_name: event?.event_name ?? null, event_match: method,
      registered_on_page: listing.registered, registered_listed: entrants.length,
      quiver_registered_count: event?.registered_count ?? null,
      entrants,
      since_last_check: before ? {
        joined: entrants.filter(e => !beforeNames.has(nameKey(e.source_name))).map(e => e.name),
        left: before.entrants.filter(e => !nowNames.has(nameKey(e.source_name))).map(e => e.name)
      } : null,
      proposed: []
    };
    if (needsReview && classification.kind === 'shoot' && entrants.length) {
      review.push({ code: `event_${method}`, detail: `${listing.title} (${listing.date}) — check which Quiver event this is`, sourceEventId: listing.sourceEventId });
    }
    if (event && entrants.length) {
      result.proposed.push({ action: 'save_upcoming_registrations', event_key: event.event_key, count: entrants.length,
        known: entrants.filter(e => e.match === 'known').length });
      if (Number(event.registered_count ?? 0) !== entrants.length) {
        result.proposed.push({ action: 'update_event_registered_count', event_key: event.event_key,
          from: event.registered_count ?? 0, to: entrants.length });
      }
    }
    for (const e of entrants) {
      if (e.match === 'ambiguous') review.push({ code: 'archer_ambiguous', detail: `${e.name} matches members ${e.candidates.join(', ')}`, sourceEventId: listing.sourceEventId });
      if (e.match === 'new_archer') review.push({ code: 'new_archer', detail: `${e.name} is not in Quiver yet${e.suggestions ? ` (similar: ${e.suggestions.join(', ')})` : ''}`, sourceEventId: listing.sourceEventId });
    }
    events.push(result);
  }
  return { planner: PLANNER_VERSION, kind: 'upcoming', today, selected_club: parsed.selectedClub, events, review };
}

const STATUS_ATTENDED = 'Attended';
const STATUS_NO_SHOW = 'Registered, did not attend';
const COMPARED = ['status', 'score', 'division', 'class_name', 'gender', 'round_name', 'scorecard_url'];

/** Source facts that have no column in quiver_results: competition division, session, red flag. */
function sourceDetails(resultId, row, listing) {
  const s = row.session ?? {};
  return { action: 'save_result_source', row: {
    result_id: resultId, competition_division: s.competition_division ?? null, session_heading: s.heading ?? null,
    session_event_title: s.event_title ?? null, session_round: s.round_heading ?? null,
    practice_time: s.practice_time ?? null, competition_time: s.competition_time ?? null, dos: s.dos ?? null, judges: s.judges ?? null,
    temperature: s.temperature ?? null, wind: s.wind ?? null, session_notes: s.notes ?? null,
    source_table_index: row.tableIndex ?? null, source_row_index: row.rowIndex ?? null, source_cells: row.cells,
    flagged_invalid: Boolean(row.flaggedInvalid), results_url: listing.url ?? null
  } };
}

export const resultId = (eventKey, memberNumber, round, division) =>
  sha256(['quiver-source', 'result', eventKey, memberNumber, round ?? '', division ?? ''].join('|')).slice(0, 24);

/**
 * A results page → proposed quiver_results rows (inserts/updates), scorecards and
 * ends, held rows and review items.
 * @param cards optional Map(scorecard URL → parseScorecardHtml output, or { error })
 */
export function planResults(parsed, quiver, listing, { today, cards = new Map() } = {}) {
  const knownCards = new Set((quiver.scorecards ?? []).flatMap(c => [c.scorecard_url, ...(c.scorecard_urls ?? [])]).filter(Boolean));
  const addCard = (resultRow, sourceName) => {
    const url = resultRow.scorecard_url;
    if (!url || knownCards.has(url)) return null;
    const parsedCard = cards.get(url);
    if (!parsedCard) return { action: 'scorecard_not_fetched', scorecard_url: url, member_number: resultRow.member_number };
    if (parsedCard.error) {
      review.push({ code: 'scorecard_parse_failed', detail: `${resultRow.member_name}: ${parsedCard.error}` });
      return { action: 'scorecard_parse_failed', scorecard_url: url, member_number: resultRow.member_number, error: parsedCard.error };
    }
    const mapped = mapScorecard(parsedCard, resultRow, { scorecardUrl: url, sourceName });
    review.push(...mapped.review);
    knownCards.add(url);
    return { action: 'insert_scorecard', card_id: cardId(url), card: mapped.card, ends: mapped.ends, stages: mapped.stages,
      card_header: mapped.header, source_validity: mapped.validity, result_stats: mapped.resultStats };
  };
  const index = memberIndex(quiver);
  const { event, method, review: eventReview } = matchEvent(quiver, listing);
  const review = parsed.reviews.map(r => ({ code: r.code, detail: `${r.detail} (table ${r.tableIndex})` }));
  if (eventReview) review.push({ code: `event_${method}`, detail: `${listing.title} (${listing.date})` });
  const eventDate = event?.event_date ?? listing.date;
  const held = eventDate && today && eventDate >= today; // shoot not finished: zero means "not scored yet"
  const existing = quiver.results.filter(r => event && r.event_key === event.event_key);
  const matched = new Set();
  const rows = parsed.tables.flatMap(t => t.rows.map(r => ({ ...r, layout: t.signature, tableIndex: t.tableIndex })));
  const scored = rows.filter(r => r.state === 'scored').length;
  const classification = classifyListing({ title: listing.title, date: eventDate, resultRows: rows.length, scoredRows: scored,
    reviewTables: parsed.reviews.filter(r => r.code === 'unknown_result_layout').length }, today);
  const changes = [];
  const pending = [];
  for (const row of rows) {
    const archer = matchArcher(index, quiver.members, row.archer);
    const score = row.total ?? row.actual;
    let status;
    if (row.state === 'scored') status = STATUS_ATTENDED;
    else if (!held && score === 0) status = STATUS_NO_SHOW;
    else { pending.push({ name: displayName(row.archer), ...archer, reason: held ? 'shoot not finished; no scores yet' : 'no scores on page' }); continue; }
    for (const w of row.warnings) review.push({ code: w, detail: `${displayName(row.archer)}: ${w}` });
    const proposed = {
      member_number: archer.member_number, member_name: displayName(row.archer), event_key: event?.event_key ?? null,
      event_date: eventDate, event_name: event?.event_name ?? listing.title, event_id: event?.event_id ?? null,
      status, score: score ?? 0, division: row.division, class_name: row.ageClass, gender: row.gender, round_name: row.round,
      average: row.average, rating: row.rating === null ? null : String(row.rating), gmb_percent: row.percentGmb,
      classification: row.classification, scorecard_url: row.scorecardUrl, results_url: listing.url ?? event?.results_url ?? null
    };
    if (!archer.member_number) {
      review.push({ code: archer.match === 'ambiguous' ? 'archer_ambiguous' : 'new_archer', detail: `${proposed.member_name} — result held until linked to a member` });
      changes.push({ action: 'hold_new_archer', row: proposed, ...archer });
      continue;
    }
    const candidates = existing.filter(r => r.member_number === archer.member_number && !matched.has(r.result_id));
    const current = candidates.find(r => r.round_name === row.round && r.division === row.division) ?? (candidates.length === 1 ? candidates[0] : null);
    if (!current) {
      proposed.result_id = resultId(proposed.event_key, proposed.member_number, proposed.round_name, proposed.division);
      proposed.year = String(eventDate ?? '').slice(0, 4) || null;
      const card = addCard(proposed, row.archer);
      if (card?.result_stats) Object.assign(proposed, card.result_stats);
      changes.push({ action: 'insert_result', row: proposed });
      changes.push(sourceDetails(proposed.result_id, row, listing));
      if (card) changes.push(card);
      continue;
    }
    matched.add(current.result_id);
    changes.push(sourceDetails(current.result_id, row, listing));
    const card = addCard({ ...current, ...proposed, result_id: current.result_id }, row.archer);
    if (card) changes.push(card);
    const diff = {};
    for (const f of COMPARED) {
      const a = current[f] ?? null;
      const b = proposed[f] ?? null;
      if (f === 'score' ? Number(a) !== Number(b) : String(a ?? '') !== String(b ?? '')) diff[f] = { from: a, to: b };
    }
    changes.push(Object.keys(diff).length
      ? { action: 'update_result', result_id: current.result_id, member_number: archer.member_number, diff }
      : { action: 'unchanged', result_id: current.result_id });
  }
  for (const r of existing) {
    if (!matched.has(r.result_id) && !changes.some(c => c.row?.member_number === r.member_number)) {
      review.push({ code: 'result_missing_from_source', detail: `${r.member_name} (${r.result_id}) is in Quiver but not on the source page` });
    }
  }
  // Event totals follow the page once results are published (held new archers count too).
  const shown = changes.filter(c => (c.row && c.action !== 'save_result_source') || c.action === 'unchanged' || c.action === 'update_result');
  const attendedNow = rows.filter(r => r.state === 'scored').length;
  if (event && !held && shown.length) {
    const next = { registered_count: shown.length, attended_count: attendedNow, no_show_count: shown.length - attendedNow };
    const from = { registered_count: event.registered_count ?? 0, attended_count: event.attended_count ?? 0, no_show_count: event.no_show_count ?? 0 };
    if (Object.keys(next).some(k => Number(from[k]) !== next[k])) changes.push({ action: 'update_event_counts', event_key: event.event_key, from, to: next });
  }
  const counts = {};
  for (const c of changes) counts[c.action] = (counts[c.action] ?? 0) + 1;
  return { planner: PLANNER_VERSION, kind: 'results', today, title: listing.title, date: eventDate,
    quiver_event_key: event?.event_key ?? null, event_match: method, kind_status: classification,
    layouts: [...new Set(rows.map(r => r.layout))], counts, pending_entrants: pending, changes, review };
}
