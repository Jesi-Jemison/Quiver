// Bridges the quiver.entries snapshot (from the database) and the pure lifecycle rules. No I/O.
import { entryKey, fingerprint, reconcileEntries } from './lifecycle.mjs';
import { sameRound } from './results.mjs';

const same = (a, b) => String(a ?? '') === String(b ?? '');

/** Key an entry would have if it were seen on a page today: aid when known, else fingerprint. */
export function snapshotKey(e) {
  if (e.entry_key && !e.entry_key.startsWith('legacy:')) return e.entry_key;
  if (e.source_aid) return `aid:${e.source_aid}`;
  return fingerprint({ archer: e.archer_name, division: e.division, round: e.round_label, ageClass: e.class_name });
}

/**
 * Turn stored entries into lifecycle "existing" items for one results table.
 * Entries migrated from the old tables hold only total/average/rating/classification, so for those the stored
 * row is the matching parsed row with just those four facts replaced: no spurious "corrected" from facts we never kept.
 */
export function toExisting(snapshot, parsedRows) {
  return snapshot.map(e => {
    let key = snapshotKey(e);
    if (e.native) return { key, state: e.state, row: e.native, entryId: e.entry_id };
    const n = v => String(v ?? '').toLowerCase().replace(/\s+/g, ' ').trim();
    // House-style round names differ between the migrated label and the page, so match on identity + sameRound.
    const match = parsedRows.find(r => entryKey(r) === key || fingerprint(r) === key ||
      (n(r.archer) === n(e.archer_name) && n(r.division) === n(e.division) && n(r.ageClass) === n(e.class_name) && sameRound(r.round, e.round_label)));
    if (match) key = e.source_aid ? `aid:${e.source_aid}` : fingerprint(match);
    const base = match ? { ...match } : { stages: [] };
    const pick = (stored, current) => (stored == null ? current ?? null : same(stored, current) ? current : Number.isNaN(Number(stored)) ? stored : Number(stored));
    const row = { ...base, total: pick(e.total, base.total), average: pick(e.average, base.average), rating: pick(e.rating, base.rating), classification: pick(e.classification, base.classification) };
    return { key, state: e.state, row, entryId: e.entry_id };
  });
}

const roundOf = rows => rows.map(r => r.round).find(Boolean) ?? null;

/** One planned change set per parsed results table. */
export function planTables(snapshot, parsed, { eventDate, capturedOn, shell = false }) {
  const plans = [];
  for (const table of parsed.tables ?? []) {
    const label = roundOf(table.rows) ?? table.session?.round_heading ?? 'Unlabelled';
    const inRound = snapshot.filter(e => sameRound(e.round_label, label) || (e.round_label === 'Unlabelled' && label === 'Unlabelled'));
    const existing = toExisting(inRound, table.rows);
    const { ops, review } = reconcileEntries(existing, table.rows, { eventDate, capturedOn, shell });
    plans.push({ roundLabel: inRound[0]?.round_label ?? label, tableOrder: table.tableIndex, signature: table.signature, newRound: !inRound.length, ops, review });
  }
  return plans;
}

/** Shape sent to the database: only the facts the entry store keeps, never raw cells. */
export function wireOp(o) {
  const r = o.row ?? {};
  return {
    op: o.op, key: o.key, adoptKey: o.adoptKey ?? null, state: o.state, reason: o.reason ?? null,
    archer: r.archer ?? null, division: r.division ?? null, ageClass: r.ageClass ?? null, gender: r.gender ?? null,
    scorecardUrl: r.scorecardUrl ?? null, total: r.total ?? null, average: r.average ?? null, rating: r.rating == null ? null : String(r.rating),
    classification: r.classification ?? null, native: r
  };
}
export const summarise = plans => plans.reduce((s, p) => {
  for (const o of p.ops) { s[o.op === 'insert' ? 'inserts' : o.state] = (s[o.op === 'insert' ? 'inserts' : o.state] || 0) + 1; }
  s.review += p.review.length; s.newRounds += p.newRound ? 1 : 0; return s;
}, { inserts: 0, review: 0, newRounds: 0 });
