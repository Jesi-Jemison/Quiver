// Replay captured result facts and apply the approved event-title classification rule.
import { shootTypeOverridden } from './plan.mjs';

export const EVENT_AGGREGATION_VERSION = 'quiver-event-aggregation-1';
const unique = values => [...new Set(values.filter(v => typeof v === 'string' && v.trim()).map(v => v.trim()))].sort();
const fields = ['source_shoot_type', 'shoot_type', 'shoot_type_source', 'source_event_titles', 'competition_divisions', 'session_headings', 'results_url'];

export function aggregateEventSources({ events, results, details, eventSource = [] }, { today = new Date().toISOString().slice(0, 10) } = {}) {
  const parents = new Map(results.map(r => [r.result_id, r.event_key]));
  const saved = new Map(eventSource.map(r => [r.event_key, r]));
  const byEvent = new Map();
  const orphanDetails = [];
  for (const d of details) {
    const key = parents.get(d.result_id);
    if (!key) { orphanDetails.push(d.result_id); continue; }
    const rows = byEvent.get(key) ?? [];
    rows.push(d); byEvent.set(key, rows);
  }
  const changes = [];
  const coverage = [];
  for (const event of [...events].sort((a, b) => a.event_key.localeCompare(b.event_key))) {
    const rows = byEvent.get(event.event_key) ?? [];
    if (!rows.length) continue;
    const before = saved.get(event.event_key);
    const headings = unique(rows.map(r => r.session_heading));
    // A type without its captured heading is not certified source evidence.
    const types = unique(rows.filter(r => r.session_heading?.trim()).map(r => r.source_shoot_type));
    if (types.some(t => !['league', 'non_league', 'mixed'].includes(t))) throw Error('Unsupported captured shoot type');
    const sourceType = types.length > 1 || types.includes('mixed') ? 'mixed' : types[0] ?? null;
    const titles = unique([event.event_name, ...rows.map(r => r.session_event_title)]);
    const titleType = titles.some(title => /\bnon(?:[ -]+)league\b/i.test(title)) ? 'non_league' : 'league';
    const urls = unique(rows.map(r => r.results_url));
    const manual = shootTypeOverridden(before);
    const row = {
      event_key: event.event_key, source_shoot_type: sourceType,
      shoot_type: manual ? before.shoot_type : titleType,
      shoot_type_source: manual ? before.shoot_type_source : titleType === 'non_league' ? 'event title' : 'league default',
      source_event_titles: unique(rows.map(r => r.session_event_title)),
      competition_divisions: unique(rows.map(r => r.competition_division)),
      session_headings: headings,
      results_url: urls.includes(event.results_url) ? event.results_url : urls.length === 1 ? urls[0] : null
    };
    coverage.push({ event_key: event.event_key, result_count: rows.length, heading_count: headings.length, source_shoot_type: sourceType, manual_override: manual });
    if (before && fields.every(k => JSON.stringify(before[k] ?? null) === JSON.stringify(row[k] ?? null))) continue;
    changes.push({ action: 'save_event_source', onlyIfNew: !before, expected_updated_at: before?.updated_at,
      row, evidence_result_ids: rows.map(r => r.result_id).sort() });
  }
  return { planner: EVENT_AGGREGATION_VERSION, kind: 'results', today, changes, data_quality: [], coverage, orphanDetails };
}
