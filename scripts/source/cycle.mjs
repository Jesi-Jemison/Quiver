// One automatic cycle, safe to run on a schedule:
//   1. the register on UpcomingEvents.aspx  → who has registered (adds the event if Quiver lacks it)
//   2. the results list on EventResults.aspx → the newest shoots
// Everything is checked first; then only ADDITIVE changes are written, each through the reviewed
// Data Mage workflow (prepare → review → commit), so every row is audited under the signed-in account.
// A changed score on an existing result is never overwritten: it becomes a notice for a Data Mage.
// Any problem stops the run and leaves a notice; nothing is written when a limit is exceeded.

import { buildOperations, applyOperations } from './apply.mjs';
import { fetchResultsPage, fetchUpcoming, HOST } from './fetch.mjs';
import { checkLatest, fetchMissingCards } from './latest.mjs';
import { eventGuid } from './hash.mjs';
import { parseResultsPage } from './results.mjs';
import { sha256 } from './hash.mjs';
import { CLUB } from './fetch.mjs';
import { planResults, planUpcoming } from './plan.mjs';
import { describeUpcomingStructure, parseUpcomingEvents } from './upcoming.mjs';

export const CYCLE_VERSION = 'quiver-cycle-1';
export const MAX_CHANGES = 3000;
// The newest shoot plus five earlier ones (about six weeks): late scoresheets and corrections are still picked up.
export const RECHECK_SHOOTS = 6;

/** Additive operations only. Score/field changes to existing results become notices instead. */
export function additiveOnly(ops, today) {
  const kept = [];
  const notices = [];
  for (const op of ops) {
    if (op.kind === 'result_update') {
      const issue_id = `src-${sha256(['quiver-source', 'result_changed', op.key, JSON.stringify(op.row)].join('|')).slice(0, 20)}`;
      notices.push({ table: 'quiver_data_quality', key: issue_id, kind: 'data_quality', label: 'Result changed on Archer\'s Diary', mustBeNew: true,
        row: { issue_id, issue: 'Result changed on Archer\'s Diary', event_date: null, member_number: op.label ?? null,
          review: `Archer's Diary now shows different values for result ${op.key} (${Object.entries(op.row).filter(([k]) => k !== 'result_id').map(([k, v]) => `${k} → ${v}`).join(', ')}). Quiver was not changed; correct it in Data Mage if the source is right.` } });
    } else kept.push(op);
  }
  return { ops: [...kept, ...notices], held: notices.length };
}

export async function runCycle({ session, records, today, rpc = null, apply = false, scorecards = true, backfill = [], maxChanges = MAX_CHANGES, log = () => {} }) {
  const report = { cycle: CYCLE_VERSION, today, apply, steps: [], written: 0, held_for_review: 0, stopped: null };

  // 1. The register.
  const registerHtml = await fetchUpcoming(session);
  const register = parseUpcomingEvents(registerHtml);
  if (register.selectedClub !== CLUB.club) throw new Error(`Register is showing "${register.selectedClub ?? 'no club'}", not ${CLUB.club}; nothing recorded.`);
  if (!register.events.length) report.register_structure = describeUpcomingStructure(registerHtml);
  const upcoming = planUpcoming(register, records, { today });
  upcoming.source = { page: 'UpcomingEvents.aspx', sha256: sha256(registerHtml) };
  // 2. The newest results.
  const latest = await checkLatest({ session, records, today, scorecards, count: RECHECK_SHOOTS });

  const plans = [{ name: 'register', plan: upcoming }, ...latest.checks.map(p => ({ name: `results ${p.role} ${p.date}`, plan: p }))];
  // Results first. An event's registered count from the register is skipped when the results step
  // already updates that event (it would go stale and stop the run).
  report.register = upcoming.events.map(e => ({ title: e.title, date: e.date, kind: e.kind, entrants: e.entrants?.length ?? 0,
    matched_by: e.event_match ?? null, in_quiver: Boolean(e.quiver_event_key) }));
  plans.push(plans.shift());
  // Optional one-off backfill: older shoots (by Archer's Diary results id) that Quiver already has but
  // may be missing result rows for. Same additive-only rules; unknown ids are refused.
  for (const raw of backfill) {
    const guid = eventGuid(raw);
    const event = guid && records.events.find(e => eventGuid(e.event_id) === guid);
    if (!event) throw new Error('Backfill: an event id is not a Quiver event; nothing recorded.');
    const url = `${HOST}/ViewResults.aspx?id=0${guid}`;
    const listing = { sourceEventId: guid, resultsId: `0${guid}`, title: event.event_name, date: event.event_date, url };
    const parsed = parseResultsPage(await fetchResultsPage(session, url), { sourceUrl: url });
    let plan = planResults(parsed, records, listing, { today, refreshNotes: scorecards });
    if (scorecards) {
      const cards = await fetchMissingCards(session, plan, url);
      if (cards.size) plan = planResults(parsed, records, listing, { today, cards, refreshNotes: scorecards });
    }
    plans.push({ name: `backfill ${event.event_date}`, plan });
  }
  let all = [];
  for (const { name, plan } of plans) {
    const touched = new Set(all.filter(o => o.table === 'quiver_events').map(o => o.key));
    const { ops, held } = additiveOnly(buildOperations(plan).filter(o => !(o.kind === 'event_count' && touched.has(o.key))), today);
    // Counts and codes only: never archer names. Event titles and dates are public club information.
    const codes = {};
    for (const r of plan.review ?? []) codes[r.code] = (codes[r.code] ?? 0) + 1;
    report.steps.push({ name, planned: ops.length, held_for_review: held, review_items: plan.review?.length ?? 0, review_codes: codes,
      ...(plan.review?.some(r => r.code === 'result_row_width') ? { skipped_row_shapes: plan.review.filter(r => r.code === 'result_row_width').slice(0, 4).map(r => r.detail) } : {}) });
    report.held_for_review += held;
    all = all.concat(ops);
  }
  // One notice or row can appear in two plans (e.g. the same archer): keep the first.
  const seen = new Set();
  all = all.filter(op => { const k = `${op.table}|${op.key}|${op.kind}`; if (seen.has(k)) return false; seen.add(k); return true; });
  report.planned = all.length;
  log(`planned ${all.length} row changes (${report.held_for_review} score changes held as notices)`);
  if (all.length > maxChanges) { report.stopped = { reason: `${all.length} changes is above the limit of ${maxChanges}; nothing written. Run it by hand and review.` }; return report; }
  if (!apply || !all.length) return report;
  if (!rpc) throw new Error('Applying needs a signed-in Data Mage connection.');

  const outcome = await applyOperations(all, rpc, { onProgress: (n, t) => log(`committed ${n}/${t}`) });
  report.written = outcome.done.length;
  report.already_present = outcome.skipped.length;
  report.stopped = outcome.stopped ? { table: outcome.stopped.table, key: outcome.stopped.key, reason: outcome.stopped.reason } : null;
  return report;
}
