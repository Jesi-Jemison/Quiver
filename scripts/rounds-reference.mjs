import { readFile } from 'node:fs/promises';
import { parsePage, digest } from './source-pipeline.mjs';
const FACE = { '+': 122, '*': 80, '#': 60, '^': 40 };
// Club outdoor definitions are versioned separately from observed results and
// the broader supplied comparison table below.
export async function clubOutdoorRounds() {
  const source = JSON.parse(await readFile(new URL('../reference/swfa-outdoor-rounds-2022.json', import.meta.url), 'utf8'));
  const names = new Set();
  for (const round of source.rounds) {
    if (names.has(round.round_name) || !round.blocks.length ||
        round.blocks.reduce((n, block) => n + block.arrows, 0) !== round.arrows ||
        round.maximum !== round.arrows * 10 ||
        round.blocks.some(block => !Number.isInteger(block.distance_m) || ![40, 60, 80, 122].includes(block.face_diameter_cm)))
      throw Error(`Invalid club outdoor round definition: ${round.round_name}`);
    names.add(round.round_name);
  }
  return source.rounds;
}
export async function suppliedRounds() {
  const body = await readFile(new URL('../reference/target-rounds-supplied.html', import.meta.url), 'utf8');
  const table = parsePage(body, 'https://archersdiary.com/TargetRounds.aspx').tables[0];
  if (!table) throw Error('Target Rounds reference table missing');
  const headers = table.rows[0].cells, output = [];
  for (const row of table.rows.slice(1)) {
    const [name, arrows, maximum] = row.cells; if (!/^\d+$/.test(arrows)) continue;
    const blocks = [], issues = [];
    row.cells.slice(3).forEach((cell, column) => {
      if (!cell) return;
      for (const token of cell.split('/')) {
        const m = token.trim().match(/^(\d+)([+*#^]?)$/);
        if (!m) { issues.push('Unsupported stage token: ' + token); continue; }
        blocks.push({ reference_block: blocks.length + 1, distance_m: Number(headers[column + 3]), arrows: Number(m[1]),
          face_diameter_cm: FACE[m[2]] || null, source_token: token, provenance: 'supplied reference; not observed',
          sequence_status: 'Reference column order; verify actual shot stage order' });
        if (!m[2]) issues.push('Missing face code');
      }
    });
    if (blocks.reduce((n, s) => n + s.arrows, 0) !== Number(arrows)) issues.push('Reference block arrows differ from round total');
    if (['X-Geelong', 'X-Newcastle', 'X-Samford'].includes(name)) issues.push('Supplied face differs from AA v7.2; verify variant');
    output.push({ round_name: name, arrows: Number(arrows), maximum: Number(maximum), blocks, issues,
      reference_version: 'supplied-2026-11-30', source_hash: digest(body), effective_from: null, promotion: 'review-only' });
  }
  return output;
}
export function stageObservations(stages) {
  // Never group by distance: two blocks at one distance may use different faces.
  const seen = new Set();
  return stages.map(s => {
    if (!s.stage_key || seen.has(s.stage_key) || !s.parent_key || !Number.isInteger(s.stage_order) || s.stage_order < 1) throw Error('Distinct stage identity, parent and positive order required');
    seen.add(s.stage_key);
    return { ...s, distance_m: s.distance_m ?? null, face_label: s.face_label ?? null,
      face_diameter_cm: s.face_diameter_cm ?? null, fact_kind: s.fact_kind || 'observed' };
  });
}

