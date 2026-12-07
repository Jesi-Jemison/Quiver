// Turns a saved proposal into reviewed admin changes and applies them through
// Quiver's existing RPCs: quiver_prepare_admin_change → quiver_review_admin_change →
// quiver_commit_admin_change (with the server-issued phrase). Every row is checked
// against what the proposal expected, so a stale proposal stops instead of overwriting.

import { nameKey } from './names.mjs';
import { sha256 } from './hash.mjs';
import { shootTypeOverridden } from './plan.mjs';

export const APPLY_VERSION = 'quiver-source-apply-2';

const noticeOps = notices => (notices ?? []).map(n => ({ table: 'quiver_data_quality', key: n.issue_id, kind: 'data_quality', label: n.issue, mustBeNew: true, row: n }));
const eventSourceOp = (c, updater) => ({ table: 'quiver_event_source_details', key: c.row.event_key, kind: 'event_source', label: c.row.event_key,
  ...(c.expected_updated_at !== undefined ? { mustExist: true, expect: { updated_at: c.expected_updated_at } } : {}),
  mustBeNew: Boolean(c.onlyIfNew), keepManual: true, row: { ...c.row, updater_version: updater } });

export const registrationId = (eventKey, sourceName) =>
  sha256(['quiver-source', 'registration', eventKey, nameKey(sourceName)].join('|')).slice(0, 24);

/** Ordered list of { table, key, row, expect } operations. Pure; no network. */
export function buildOperations(proposal, { now = new Date().toISOString() } = {}) {
  const ops = [];
  const updater = `${APPLY_VERSION}/${proposal.planner}`;
  if (proposal.kind === 'upcoming') {
    for (const event of proposal.events) {
      if (!event.quiver_event_key || event.kind !== 'shoot') continue;
      for (const c of event.proposed.filter(p => p.action === 'insert_event')) {
        ops.push({ table: 'quiver_events', key: c.row.event_key, kind: 'event', label: c.row.event_name, mustBeNew: true, row: c.row });
      }
      for (const e of event.entrants) {
        const key = registrationId(event.quiver_event_key, e.source_name);
        ops.push({ table: 'quiver_upcoming_registrations', key, kind: 'registration', label: e.name,
          row: { registration_id: key, event_key: event.quiver_event_key, source_name: e.source_name, member_number: e.member_number,
            ozbow: e.ozbow ?? null, entry_detail: e.entry_detail ?? null, flight: e.flight ?? null, competition_division: e.competition_division ?? null, status: 'registered', last_seen: now, source_sha256: proposal.source.sha256, updater_version: updater } });
      }
      for (const name of event.since_last_check?.left ?? []) {
        const key = registrationId(event.quiver_event_key, name);
        ops.push({ table: 'quiver_upcoming_registrations', key, kind: 'withdrawal', label: name, skipIfMissing: true,
          row: { registration_id: key, status: 'withdrawn', last_seen: now, source_sha256: proposal.source.sha256, updater_version: updater } });
      }
      const count = event.proposed.find(p => p.action === 'update_event_registered_count');
      if (count) ops.push({ table: 'quiver_events', key: event.quiver_event_key, kind: 'event_count', label: event.title, mustExist: true,
        expect: { registered_count: count.from }, row: { event_key: event.quiver_event_key, registered_count: count.to } });
      for (const c of event.proposed.filter(p => p.action === 'save_event_source')) ops.push(eventSourceOp(c, updater));
      ops.push(...noticeOps(event.data_quality));
    }
    return ops;
  }
  if (proposal.kind === 'results') {
    // New event and archers first, so results (and notices) can point at them.
    for (const c of proposal.changes.filter(c => c.action === 'insert_event')) {
      ops.push({ table: 'quiver_events', key: c.row.event_key, kind: 'event', label: c.row.event_name, mustBeNew: true, row: c.row });
    }
    for (const c of proposal.changes.filter(c => c.action === 'insert_member')) {
      ops.push({ table: 'quiver_members', key: c.member.member_number, kind: 'member', label: c.member.name, mustBeNew: true, row: c.member });
    }
    for (const c of proposal.changes) {
      if (c.action === 'insert_result') ops.push({ table: 'quiver_results', key: c.row.result_id, kind: 'result', label: c.row.member_name, mustBeNew: true, row: c.row });
      if (c.action === 'update_result') ops.push({ table: 'quiver_results', key: c.result_id, kind: 'result_update', label: c.member_number, mustExist: true,
        expect: Object.fromEntries(Object.entries(c.diff).map(([k, v]) => [k, v.from])),
        row: { result_id: c.result_id, ...Object.fromEntries(Object.entries(c.diff).map(([k, v]) => [k, v.to])) } });
    }
    for (const c of proposal.changes.filter(c => c.action === 'save_result_source')) {
      ops.push({ table: 'quiver_result_source_details', key: c.row.result_id, kind: 'result_source', label: c.row.result_id, row: c.row });
    }
    for (const c of proposal.changes.filter(c => c.action === 'save_event_source')) ops.push(eventSourceOp(c, updater));
    for (const c of proposal.changes.filter(c => c.action === 'update_event_counts')) {
      ops.push({ table: 'quiver_events', key: c.event_key, kind: 'event_counts', label: c.event_key, mustExist: true, expect: c.from, row: { event_key: c.event_key, ...c.to } });
    }
        for (const c of proposal.changes.filter(c => c.action === 'enrich_scorecard_stages')) {
      for(const stage of c.stages)ops.push({table:'quiver_scorecard_stages',key:stage.stage_id,kind:'stage_enrichment',label:c.card_id,mustBeNew:true,row:stage});
    }
    for (const c of proposal.changes.filter(c => c.action === 'insert_scorecard')) {
      ops.push({ table: 'quiver_scorecards', key: c.card_id, kind: 'scorecard', label: c.card.member_name, mustBeNew: true, row: c.card });
      for (const stage of c.stages ?? []) ops.push({ table: 'quiver_scorecard_stages', key: stage.stage_id, kind: 'scorecard_stage', label: `${c.card.member_name} distance ${stage.stage_index}`, mustBeNew: true, row: stage });
      for (const end of c.ends) ops.push({ table: 'quiver_ends', key: end.end_id, kind: 'end', label: `${c.card.member_name} end ${end.line_number}`, mustBeNew: true, row: end });
    }
    for(const card of proposal.changes.filter(c=>c.notes?.length)){
      ops.push({table:"quiver_end_source_notes",key:card.card_id,kind:"end_source_notes",notes:card.notes});
    }
    ops.push(...noticeOps(proposal.data_quality));
    return ops;
  }
  throw new Error(`Unknown proposal kind: ${proposal.kind}`);
}

const same = (a, b) => (a === null || a === undefined ? null : String(a)) === (b === null || b === undefined ? null : String(b)) ||
  (a !== null && b !== null && a !== undefined && b !== undefined && Number(a) === Number(b) && !Number.isNaN(Number(a)));

/**
 * Applies operations one by one. `rpc(name, args)` calls Supabase as the signed-in Data Mage.
 * Stops at the first problem and reports exactly what was committed.
 */
export async function applyOperations(ops, rpc, { onProgress = () => {} } = {}) {
  const done = [];
  const skipped = [];
  for (const op of ops) {
    if (op.kind === 'end_source_notes') {
      const saved = await rpc('quiver_save_end_source_notes', { p_card: op.key, p_rows: op.notes });
      const entry = { table: op.table, key: op.key, kind: op.kind };
      if (saved) done.push(entry);
      else skipped.push({ ...entry, reason: 'no new matching notes' });
      onProgress(done.length, ops.length);
      continue;
    }
    let prepared = await rpc('quiver_prepare_admin_change', { p_table: op.table, p_operation: 'save', p_key: op.key, p_row: op.row });
    const before = prepared.before;
    // A shoot type a Data Mage set by hand is never overwritten; the source's view is still recorded.
    if (op.keepManual && !op.mustBeNew && shootTypeOverridden(before)) {
      const { shoot_type, shoot_type_source, ...row } = op.row;
      prepared = await rpc('quiver_prepare_admin_change', { p_table: op.table, p_operation: 'save', p_key: op.key, p_row: row });
    }
    // Nothing to change: every field we would write already has that value (bookkeeping fields aside).
    const BOOKKEEPING = new Set(['last_seen', 'updater_version', 'source_sha256']);
    const jsonSame = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
    if (before && !op.mustBeNew && Object.entries(op.row).every(([k, v]) => BOOKKEEPING.has(k) || same(before[k], v) || jsonSame(before[k], v))) {
      skipped.push({ ...op, reason: 'already up to date' }); continue;
    }
    if (op.mustBeNew && before) { skipped.push({ ...op, reason: 'already in Quiver' }); continue; }
    if (op.skipIfMissing && !before) { skipped.push({ ...op, reason: 'nothing to withdraw' }); continue; }
    if (op.mustExist && !before) return { done, skipped, stopped: { ...op, reason: 'expected record is missing; run the check again' } };
    for (const [field, value] of Object.entries(op.expect ?? {})) {
      if (!same(before?.[field], value)) return { done, skipped, stopped: { ...op, reason: `${field} is now ${before?.[field]}, the proposal expected ${value}; run the check again` } };
    }
    await rpc('quiver_review_admin_change', { p_request: prepared.request_id });
    await rpc('quiver_commit_admin_change', { p_request: prepared.request_id, p_confirmation: prepared.phrase });
    done.push({ table: op.table, key: op.key, kind: op.kind });
    onProgress(done.length, ops.length);
  }
  return { done, skipped, stopped: null };
}
