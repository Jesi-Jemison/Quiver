// Compares parsed Archer's Diary pages with the current Quiver records and
// produces a proposal: what would be added or changed, and what needs a person
// to decide. Nothing here writes to the database.
//
// Quiver rules this follows (AGENTS.md):
//  - score > 0 = Attended; score 0 = Registered, did not attend; no row = no registration.
//  - So pre-shoot entrants are NOT results. They are proposed as upcoming
//    registrations, and only become results once scores are published.
//  - A name that matches no member is a new archer: their result still goes in,
//    under a provisional member created with Quiver's own six-digit scheme, and a
//    data-quality notice tells a Data Mage to check it (it may be a misspelling).
//  - A name that matches several members can't be guessed: held, with a notice.
//  - Every review item becomes a private quiver_data_quality notice.

import { cardId, mapScorecard, scorecardUrls } from './cards.mjs';
import { classifyListing } from './classify.mjs';
import { eventGuid, sha256 } from './hash.mjs';
import { displayName, nameKey } from './names.mjs';
import { shootTypeFromTitle } from './results.mjs';

export const PLANNER_VERSION = 'quiver-source-plan-2';

/**
 * Quiver's generated dashboard number for a name (scripts/prepare_snapshot.py):
 * sha256("quiver-member-v1:" + casefolded name), first 12 hex digits, mod 900000 + 100000,
 * stepping forward past numbers already used. Not an official club membership number.
 */
export function newMemberNumber(name, used) {
  const canonical = String(name ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
  let candidate = 100000 + Number(BigInt(`0x${sha256(`quiver-member-v1:${canonical}`).slice(0, 12)}`) % 900000n);
  while (used.has(String(candidate).padStart(6, '0'))) candidate = 100000 + ((candidate - 100000 + 1) % 900000);
  const number = String(candidate).padStart(6, '0');
  used.add(number);
  return number;
}

/** Manual selections are sticky; legacy source disagreements remain overrides, but defaults over missing evidence do not. */
export const shootTypeOverridden = saved => Boolean(saved?.manual_override || ['Data Mage', 'Manual event list'].includes(saved?.shoot_type_source) || (saved?.shoot_type && saved?.source_shoot_type && saved.shoot_type !== saved.source_shoot_type));

const ISSUE_LABELS = {
  new_archer: 'New archer from Archer\'s Diary', archer_ambiguous: 'Archer name matches several members',
  event_date_only: 'Event matched by date only', event_ambiguous_date: 'Event match ambiguous', event_not_in_quiver: 'Event not in Quiver',
  scorecard_parse_failed: 'Scorecard could not be read', result_missing_from_source: 'Result no longer on Archer\'s Diary',
  flagged_invalid: 'Scoresheet flagged invalid on Archer\'s Diary', event_created: 'Event added from Archer\'s Diary', shoot_type_changed: 'Shoot type differs from Data Mage setting'
};

/** Review items → private quiver_data_quality notices (stable ids, so re-runs don't duplicate). */
export function dataQualityNotices(review, { event, listing }) {
  const seen = new Set();
  return review.flatMap(r => {
    const issue_id = `src-${sha256(['quiver-source', r.code, event?.event_key ?? listing?.sourceEventId ?? '', r.detail].join('|')).slice(0, 20)}`;
    if (seen.has(issue_id)) return [];
    seen.add(issue_id);
    return [{ issue_id, issue: ISSUE_LABELS[r.code] ?? `Source check: ${r.code.replace(/_/g, ' ')}`,
      event_date: event?.event_date ?? listing?.date ?? null, member_number: r.member_number ?? null, member_name: r.member_name ?? null,
      event_id: event?.event_id ?? listing?.sourceEventId ?? null, scorecard_url: r.scorecard_url ?? null,
      review: `${r.detail} — found by the Archer's Diary source updater` }];
  });
}

const titleKey = t => String(t ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
// "SWFA 43 - Non League" and "SWFA League 43" are the same shoot: compare without the league wording.
const coreKey = t => titleKey(t).replace(/\b(non|league)\b/g, ' ').replace(/\s+/g, ' ').trim();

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
  const sameCore = sameDay.filter(e => coreKey(e.event_name) === coreKey(title));
  if (sameCore.length === 1) return { event: sameCore[0], method: 'date_and_name' };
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
    let { event, method, review: needsReview } = matchEvent(quiver, listing);
    const classification = classifyListing({ title: listing.title, date: listing.date, entrants: listing.entrants.length }, today);
    let newEvent = null;
    if (!event && method === 'not_in_quiver' && classification.kind === 'shoot' && listing.entrants.length && listing.date && listing.title) {
      // Someone has registered for a shoot Quiver doesn't have yet: add it so the register can be saved.
      const eventId = `0${listing.sourceEventId}`;
      newEvent = { event_key: newEventKey(listing.date, listing.title, eventId), event_date: listing.date, event_name: listing.title,
        event_id: eventId, results_url: null, registered_count: 0, attended_count: 0, no_show_count: 0 };
      event = newEvent;
      method = 'created_from_register';
    }
    const entrants = listing.entrants.map(e => ({ source_name: e.name, name: displayName(e.name), ozbow: e.ozbow ?? null, entry_detail: e.entry_detail ?? null, flight: e.flight ?? null, competition_division: e.competition_division ?? null,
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
      proposed: newEvent ? [{ action: 'insert_event', row: newEvent }] : []
    };
    if (newEvent) review.push({ code: 'event_created', detail: `${listing.title} (${listing.date}) was not in Quiver; added from the Archer's Diary register`, sourceEventId: listing.sourceEventId });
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
    if (event && classification.kind === 'shoot' && shootTypeFromTitle(listing.title)) {
      // A first guess from the register title, only if nothing is recorded yet. The results
      // headings replace it later; a Data Mage's choice is never replaced.
      const type = shootTypeFromTitle(listing.title);
      result.proposed.push({ action: 'save_event_source', onlyIfNew: true, row: {
        event_key: event.event_key, source_shoot_type: type, shoot_type: type,
        shoot_type_source: type === 'non_league' ? 'event title' : 'league default', source_event_titles: [listing.title] } });
    }
    for (const e of entrants) {
      if (e.match === 'ambiguous') review.push({ code: 'archer_ambiguous', member_name: e.name, detail: `${e.name} registered for ${listing.title}; matches members ${e.candidates.join(', ')}`, sourceEventId: listing.sourceEventId });
      if (e.match === 'new_archer') review.push({ code: 'new_archer', member_name: e.name, detail: `${e.name} registered for ${listing.title} and is not in Quiver yet${e.suggestions ? ` (similar: ${e.suggestions.join(', ')})` : ''}`, sourceEventId: listing.sourceEventId });
    }
    result.data_quality = event ? dataQualityNotices(review.filter(r => r.sourceEventId === listing.sourceEventId), { event, listing }) : [];
    events.push(result);
  }
  return { planner: PLANNER_VERSION, kind: 'upcoming', today, selected_club: parsed.selectedClub, events, review };
}

const STATUS_ATTENDED = 'Attended';
const STATUS_NO_SHOW = 'Registered, did not attend';
const COMPARED = ['status', 'score', 'division', 'class_name', 'gender', 'round_name', 'scorecard_url', 'average', 'rating', 'gmb_percent', 'classification'];

/** Source facts that have no column in quiver_results: competition division, session, red flag. */
function sourceDetails(resultId, row, listing, recordedScore=row.actual??row.total) {
  const s = row.session ?? {};
  return { action: 'save_result_source', row: {
    result_id: resultId,
    source_actual_score:row.actual??row.total,source_adjusted_total:row.actual===null?null:row.total,source_handicap:row.handicap,source_handicap_change:row.handicapChange??null,source_allowance:row.allowed,recorded_score_kind:row.actual!==null&&Number(recordedScore)!==Number(row.actual)?'adjusted_total':'actual',competition_division: s.competition_division ?? null, session_heading: s.heading ?? null,
    session_event_title: s.event_title ?? null, session_round: s.round_heading ?? null,
    practice_time: s.practice_time ?? null, competition_time: s.competition_time ?? null, dos: s.dos ?? null, judges: s.judges ?? null,
    temperature: s.temperature ?? null, wind: s.wind ?? null, session_notes: s.notes ?? null,
    source_shoot_type: s.source_shoot_type ?? null,
    source_table_index: row.tableIndex ?? null, source_row_index: row.rowIndex ?? null, source_cells: row.cells,
    source_rank:row.place??null,source_rank_scope:row.place==null?null:(s.heading??'Source result table'),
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
/** Quiver's event key for a new event, as scripts/prepare_snapshot.py makes it: key_hash(date, title, id without leading 0s). */
export const newEventKey = (date, title, eventId) =>
  sha256([date ?? '', title ?? '', String(eventId ?? '').trim().toLowerCase().replace(/^0+/, '')].join('\x1f')).slice(0, 24);

export function planResults(parsed, quiver, listing, { today, cards = new Map(), refreshStages = false, refreshNotes = false, createMissingEvent = false } = {}) {
  const knownCards = new Set((quiver.scorecards ?? []).flatMap(scorecardUrls).filter(Boolean));
  const addCard = (resultRow, sourceName) => {
    const url = resultRow.scorecard_url;
    if(!url)return null;
    const known=knownCards.has(url);
    if(known&&!refreshStages&&!refreshNotes)return null;
    const parsedCard = cards.get(url);
    if (!parsedCard) return { action: 'scorecard_not_fetched', scorecard_url: url, member_number: resultRow.member_number };
    if (parsedCard.error) {
      review.push({ code: 'scorecard_parse_failed', detail: `${resultRow.member_name}: ${parsedCard.error}` });
      return { action: 'scorecard_parse_failed', scorecard_url: url, member_number: resultRow.member_number, error: parsedCard.error };
    }
    const mapped = mapScorecard(parsedCard, resultRow, { scorecardUrl: url, sourceName });
        review.push(...mapped.review);
    if(known){
      const matches=(quiver.scorecards||[]).filter(c=>scorecardUrls(c).includes(url));
      if(matches.length!==1)return {action:'scorecard_parse_failed',scorecard_url:url,error:'Existing card identity is ambiguous'};
      const id=matches[0].card_id;
      const notes=scorecardUrls(matches[0]).length===1?mapped.notes:[];
      if(!refreshStages)return notes.length?{action:"capture_scorecard_notes",card_id:id,notes}:null;
      return {action:'enrich_scorecard_stages',card_id:id,notes,stages:mapped.stages.map(s=>({...s,card_id:id,stage_id:sha256('quiver-enrichment-stage:'+id+':'+s.stage_index).slice(0,24)})),source_validity:mapped.validity};
    }
    knownCards.add(url);
    return { action: 'insert_scorecard', card_id: cardId(url), card: mapped.card, ends: mapped.ends, stages: mapped.stages, notes: mapped.notes,
      card_header: mapped.header, source_validity: mapped.validity, result_stats: mapped.resultStats };
  };
  const index = memberIndex(quiver);
  let { event, method, review: eventReview } = matchEvent(quiver, listing);
  const review = parsed.reviews.map(r => ({ code: r.code, detail: `${r.detail} (table ${r.tableIndex})` }));
  let newEvent = null;
  const hasScores = parsed.tables.some(t => t.rows.some(r => r.state === 'scored'));
  if (!event && method === 'not_in_quiver' && createMissingEvent && listing.sourceEventId && listing.date && listing.title && hasScores) {
    // A Shirewood results page Quiver has never seen: add the event (same key scheme as the workbook import).
    const eventId = `0${eventGuid(listing.sourceEventId)}`;
    newEvent = { event_key: newEventKey(listing.date, listing.title, eventId), event_date: listing.date, event_name: listing.title,
      event_id: eventId, results_url: listing.url ?? null, registered_count: 0, attended_count: 0, no_show_count: 0 };
    event = newEvent;
    method = 'created_from_results_list';
    review.push({ code: 'event_created', detail: `${listing.title} (${listing.date}) was not in Quiver; added from the Archer's Diary results list` });
  } else if (eventReview) review.push({ code: `event_${method}`, detail: `${listing.title} (${listing.date})` });
  const eventDate = event?.event_date ?? listing.date;
  const held = eventDate && today && eventDate >= today; // shoot not finished: zero means "not scored yet"
  const existing = quiver.results.filter(r => event && r.event_key === event.event_key);
  const matched = new Set();
  const rows = parsed.tables.flatMap(t => t.rows.map(r => ({ ...r, layout: t.signature, tableIndex: t.tableIndex })));
  const scored = rows.filter(r => r.state === 'scored').length;
  const classification = classifyListing({ title: listing.title, date: eventDate, resultRows: rows.length, scoredRows: scored,
    reviewTables: parsed.reviews.filter(r => r.code === 'unknown_result_layout').length }, today);
  const changes = newEvent ? [{ action: 'insert_event', row: newEvent }] : [];
  const pending = [];
  const used = new Set(quiver.members.map(m => m.member_number));
  const created = new Map(); // nameKey → provisional member number (one per new person per page)
  for (const row of rows) {
    const archer = matchArcher(index, quiver.members, row.archer);
    if (archer.match === 'new_archer' && created.has(nameKey(row.archer))) Object.assign(archer, { member_number: created.get(nameKey(row.archer)), match: 'new_archer_created' });
    const score = row.total ?? row.actual;
    let status;
    if (row.state === 'scored') status = STATUS_ATTENDED;
    else if (!held && hasScores && score === 0) status = STATUS_NO_SHOW;
    else { pending.push({ name: displayName(row.archer), ...archer, reason: held ? 'shoot not finished; no scores yet' : 'no scores on page' }); continue; }
    for (const w of row.warnings) review.push({ code: w, member_name: displayName(row.archer), detail: `${displayName(row.archer)}: ${w}` });
    if (row.flaggedInvalid) review.push({ code: 'flagged_invalid', member_name: displayName(row.archer), scorecard_url: row.scorecardUrl, detail: `${displayName(row.archer)}: score shown in red (scoresheet has an error or is invalid)` });
    const proposed = {
      member_number: archer.member_number, member_name: displayName(row.archer), event_key: event?.event_key ?? null,
      event_date: eventDate, event_name: event?.event_name ?? listing.title, event_id: event?.event_id ?? null,
      status, score: score ?? 0, division: row.division, class_name: row.ageClass, gender: row.gender, round_name: row.round,
      average: row.average, rating: row.rating === null ? null : String(row.rating), gmb_percent: row.percentGmb,
      classification: row.classification, scorecard_url: row.scorecardUrl, results_url: listing.url ?? event?.results_url ?? null
    };
    if (archer.match === 'ambiguous') {
      review.push({ code: 'archer_ambiguous', member_name: proposed.member_name, detail: `${proposed.member_name} matches members ${archer.candidates.join(', ')} — result held until a Data Mage picks one` });
      changes.push({ action: 'hold_ambiguous_archer', row: proposed, ...archer });
      continue;
    }
    if (!archer.member_number) {
      // New person: create a provisional member so the result shows, and tell a Data Mage.
      const number = newMemberNumber(proposed.member_name, used);
      created.set(nameKey(row.archer), number);
      archer.member_number = number;
      proposed.member_number = number;
      changes.push({ action: 'insert_member', member: {
        member_number: number, name: proposed.member_name, original_name: row.archer,
        activity_status: 'Active', last_division: row.division, last_class: row.ageClass, last_gender: row.gender, last_round: row.round,
        first_attended: row.state === 'scored' ? eventDate : null, last_attended: row.state === 'scored' ? eventDate : null,
        source_kind: 'source updater (provisional)'
      } });
      review.push({ code: 'new_archer', member_number: number, member_name: proposed.member_name,
        detail: `${proposed.member_name}${row.archer !== proposed.member_name ? ` ("${row.archer}")` : ''} was not in Quiver; added as provisional member ${number}${archer.suggestions ? `. Possibly the same person as ${archer.suggestions.join(', ')} — merge if so` : ''}` });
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
    if(row.actual!==null&&Number(current.score)===Number(row.total))proposed.score=current.score;
    changes.push(sourceDetails(current.result_id, row, listing, current.score));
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
  // The scoresheet can carry an explicit validity warning even when the results HTML omits its red style.
  for (const card of changes.filter(c => c.action === 'insert_scorecard' && /incomplete|invalid|error/i.test(c.source_validity ?? ''))) {
    const result = changes.find(c => c.action === 'insert_result' && c.row.scorecard_url === card.card.scorecard_url)?.row ?? existing.find(r => r.scorecard_url === card.card.scorecard_url);
    const details = changes.find(c => c.action === 'save_result_source' && c.row.result_id === result?.result_id);
    if (details && !details.row.flagged_invalid) {
      details.row.flagged_invalid = true;
      review.push({code:'flagged_invalid',member_name:card.card.member_name,scorecard_url:card.card.scorecard_url,detail:`Scoresheet explicitly marked: ${card.source_validity}`});
    }
  }
  // Event type follows the title rule; captured heading types remain separately recorded as source facts.
  if (event && parsed.tables.length) {
    const sessions = parsed.tables.map(t => t.session).filter(Boolean);
    const types = [...new Set(sessions.map(x => x.source_shoot_type).filter(Boolean))];
    const sourceType = types.length === 1 ? types[0] : types.length > 1 ? 'mixed' : null;
    const sourceTitles = [...new Set(sessions.map(x => x.event_title).filter(Boolean))];
    const titlePool = [...sourceTitles, event.event_name, listing.title].filter(Boolean);
    const selectedType = titlePool.some(value => shootTypeFromTitle(value) === 'non_league') ? 'non_league' : 'league';
    const saved = quiver.eventSource?.[event.event_key];
    const manual = shootTypeOverridden(saved);
    if (manual && sourceType && saved.shoot_type !== sourceType) {
      review.push({ code: 'shoot_type_changed', detail: `Captured headings say ${sourceType}; manual selection ${saved.shoot_type} is kept` });
    }
    changes.push({ action: 'save_event_source', row: {
      event_key: event.event_key, source_shoot_type: sourceType,
      shoot_type: manual ? saved.shoot_type : selectedType,
      shoot_type_source: manual ? saved.shoot_type_source : selectedType === 'non_league' ? 'event title' : 'league default',
      source_event_titles: sourceTitles,
      competition_divisions: [...new Set(sessions.map(x => x.competition_division).filter(Boolean))],
      session_headings: sessions.map(x => x.heading), results_url: listing.url ?? event.results_url ?? null
    } });
  }
  // Event totals follow the page once results are published (held new archers count too).
  const shown = changes.filter(c => (c.row && !['save_result_source', 'save_event_source', 'insert_event'].includes(c.action)) || c.action === 'unchanged' || c.action === 'update_result');
  // One person may be listed in several rounds. A zero in another round is not a second registration or a no-show.
  const people = new Map();
  for (const row of rows) {
    if (row.state !== 'scored' && (row.total ?? row.actual) !== 0) continue;
    const match = matchArcher(index, quiver.members, row.archer);
    const key = match.member_number ?? created.get(nameKey(row.archer)) ?? nameKey(row.archer);
    people.set(key, Boolean(people.get(key)) || row.state === 'scored');
  }
  const attendedNow = [...people.values()].filter(Boolean).length;
  if (event && !held && shown.length) {
    const next = { registered_count: people.size, attended_count: attendedNow, no_show_count: people.size - attendedNow };
    const from = { registered_count: event.registered_count ?? 0, attended_count: event.attended_count ?? 0, no_show_count: event.no_show_count ?? 0 };
    if (Object.keys(next).some(k => Number(from[k]) !== next[k])) changes.push({ action: 'update_event_counts', event_key: event.event_key, from, to: next });
  }
  const counts = {};
  for (const c of changes) counts[c.action] = (counts[c.action] ?? 0) + 1;
  return { planner: PLANNER_VERSION, kind: 'results', today, title: listing.title, date: eventDate,
    quiver_event_key: event?.event_key ?? null, event_match: method, kind_status: classification,
    layouts: [...new Set(rows.map(r => r.layout))], counts, pending_entrants: pending, changes, review,
    data_quality: dataQualityNotices(review, { event, listing }) };
}
