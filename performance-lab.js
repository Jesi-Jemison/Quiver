/* Read-only club policy previews. No official award or source score is assigned here. */
(function (root) {
  'use strict';
  const VERSION = 'quiver-lab-1';
  const WINDOWS = [1, 3, 6, 12, 18, 24, 36, 48, 60];
  const DIMENSIONS = ['class_name', 'gender', 'bow_type', 'club_division', 'discipline', 'round_name', 'distance_m', 'face'];
  function day(v) {
    const s = String(v || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return '';
    const d = new Date(s + 'T00:00:00Z');
    return Number.isFinite(+d) && d.toISOString().slice(0, 10) === s ? s : '';
  }
  function monthsBefore(value, months) {
    if (!day(value) || !Number.isInteger(months) || months < 0) throw Error('Valid date and calendar months required');
    const d = new Date(day(value) + 'T00:00:00Z'), original = d.getUTCDate();
    d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - months);
    d.setUTCDate(Math.min(original, new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()));
    return d.toISOString().slice(0, 10);
  }
  function number(v) { return v === '' || v === null || v === undefined || !Number.isFinite(Number(v)) ? null : Number(v); }
  function unique(rows, key) {
    const seen = new Set();
    return rows.filter(r => { if (!r[key]) return true; if (seen.has(r[key])) return false; seen.add(r[key]); return true; });
  }
  function normalize(r) {
    return { ...r, bow_type: r.bow_type || r.division || 'Unknown', gender: r.gender || 'Source unknown',
      class_name: r.class_name || 'Unknown', club_division: r.club_division || r.competition_division || 'Unreviewed',
      discipline: r.discipline || 'Unknown', face: r.face || r.target_face || 'Unknown' };
  }
  function eligible(r) { return day(r.event_date) && number(r.source_actual_score ?? (r.recorded_score_kind==='adjusted_total'?null:r.score)) > 0 && !r.invalid && !r.withdrawn && !['invalid', 'withdrawn'].includes(String(r.status).toLowerCase()); }
  function comparable(r) { return JSON.stringify(DIMENSIONS.map(k => normalize(r)[k] ?? null)); }
  function measure(r, metric) {
    if (!eligible(r)) return null;
    if (metric === 'score') return number(r.source_actual_score ?? (r.recorded_score_kind==='adjusted_total'?null:r.score));
    if (metric === 'rating') return r.rating_verified === true && number(r.rating) > 0 ? number(r.rating) : null;
    if (metric === 'average_arrow') {
      const n = number(r.verified_arrows), p = number(r.verified_arrow_points);
      return n > 0 && p !== null && p >= 0 && p <= n * 10 ? p / n : null;
    }
    throw Error('Unsupported performance metric');
  }
  function filter(rows, filters = {}, cutoff) {
    if (!day(cutoff)) throw Error('An explicit cutoff date is required');
    const from = filters.from || monthsBefore(cutoff, 12), to = filters.to || cutoff;
    if (!day(from) || !day(to) || from > to) throw Error('Invalid date range');
    return unique(rows, 'result_id').map(normalize).filter(r => day(r.event_date) && r.event_date >= from && r.event_date <= to && r.event_date <= cutoff &&
      DIMENSIONS.every(k => !filters[k] || filters[k] === 'All' || String(r[k] ?? 'Unknown') === String(filters[k])));
  }
  function group(rows, dimensions, metric = 'score') {
    if (dimensions.some(k => !DIMENSIONS.includes(k))) throw Error('Unsupported grouping');
    const groups = new Map();
    for (const r of unique(rows, 'result_id').map(normalize)) {
      const v = measure(r, metric); if (v === null) continue;
      // Never mix raw scores or per-arrow means from different round/face cohorts.
      const key = JSON.stringify([dimensions.map(k => r[k]), comparable(r)]);
      const g = groups.get(key) || { group: Object.fromEntries(dimensions.map(k => [k, r[k]])), comparison_key: comparable(r), metric, sum: 0, denominator: 0, samples: 0, members: new Set() };
      g.sum += metric === 'average_arrow' ? number(r.verified_arrow_points) : v;
      g.denominator += metric === 'average_arrow' ? number(r.verified_arrows) : 1;
      g.samples++; g.members.add(r.member_number); groups.set(key, g);
    }
    return [...groups.values()].map(g => ({ ...g, mean: g.sum / g.denominator, members: g.members.size }));
  }
  function improvement(current, history, months, metric = 'score', minimum = 3) {
    if (!WINDOWS.includes(months) || !Number.isInteger(minimum) || minimum < 1) throw Error('Choose a supported window and minimum sample');
    const value = measure(current, metric), from = day(current.event_date) ? monthsBefore(current.event_date, months) : '';
    const earlier = unique(history, 'result_id').filter(r => r.member_number === current.member_number && comparable(r) === comparable(current) &&
      day(r.event_date) && r.event_date >= from && r.event_date < current.event_date && measure(r, metric) !== null);
    const baseline = earlier.length ? earlier.reduce((n, r) => n + measure(r, metric), 0) / earlier.length : null;
    return { result_id: current.result_id, window_months: months, from, before: day(current.event_date), same_day: 'excluded', metric,
      samples: earlier.length, baseline, value, difference: value !== null && earlier.length >= minimum ? value - baseline : null,
      eligibility: value === null ? 'Unverified performance' : earlier.length < minimum ? 'Insufficient earlier history' : 'Preview eligible', version: VERSION };
  }
  function firstSeen(cards) {
    return unique(cards, 'card_id').filter(c => day(c.event_date) && c.confirmed === true && number(c.total) > 0 && !c.invalid && !c.partial)
      .sort((a, b) => a.event_date.localeCompare(b.event_date) || String(a.card_id).localeCompare(String(b.card_id)))[0]?.event_date || null;
  }
  function league(member, cards, events, { from, to, approved = false } = {}) {
    if (!day(from) || !day(to) || from > to) throw Error('Explicit league period required');
    const allowed = new Set(events.filter(e => e.league_status === 'league' && day(e.event_date) && e.event_date >= from && e.event_date <= to).map(e => e.event_key));
    const dates = new Map();
    for (const c of cards) if (c.member_number === member && c.confirmed === true && !c.partial && !c.invalid && number(c.total) > 0 && allowed.has(c.event_key)) {
      const date = events.find(e => e.event_key === c.event_key)?.event_date;
      dates.set(c.event_key, date);
    }
    const shoots = [...dates].sort((a, b) => a[1].localeCompare(b[1]) || a[0].localeCompare(b[0]));
    return { count: shoots.length, fifth_shoot: shoots[4]?.[1] || null, marker: approved && shoots.length >= 5,
      preview_marker: shoots.length >= 5, policy_status: approved ? 'Approved' : 'Preview - club approval required' };
  }
  function resolveMapping(row, mappings) {
    const relevant = mappings.filter(m => m.enabled && day(m.effective_from) && day(row.event_date) >= m.effective_from && (!m.effective_to || day(row.event_date) <= m.effective_to) &&
      Object.entries(m.scope || {}).every(([k, v]) => String(row[k]) === String(v)));
    const ranked = relevant.map(m => ({ m, priority: (m.kind === 'override' ? 100 : m.kind === 'observed' ? 50 : 0) + Object.keys(m.scope || {}).length }));
    const top = Math.max(...ranked.map(r => r.priority));
    const matches = ranked.filter(r => r.priority === top);
    return matches.length === 1 ? { value: matches[0].m.value, rule: matches[0].m.mapping_id, conflict: null } :
      { value: null, rule: null, conflict: matches.length ? 'Ambiguous overlapping mappings' : 'No verified mapping' };
  }
  function gmbHypothesis(rating, threshold) {
    const r = number(rating), t = number(threshold);
    return { percent: r > 0 && t > 0 ? 100 * r / t : null, status: 'Experimental display hypothesis', confers_classification: false };
  }
  function handicapCutoff(importDate, eventDate) {
    if (!day(importDate) || !day(eventDate)) throw Error('Valid import and event dates required');
    const d = new Date(day(eventDate) + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() - 1);
    return [day(importDate), d.toISOString().slice(0, 10)].sort()[0];
  }
  function handicapPreview({ maximum, expected, actual, calculator_evidence }) {
    const max = number(maximum), exp = number(expected), score = number(actual);
    if (!calculator_evidence || max === null || exp === null || score === null || exp < 0 || exp > max || score < 0 || score > max) return null;
    return { allowance: max - exp, adjusted: score + max - exp, status: 'Calculator-evidence preview', calculator_evidence };
  }
  function pointsPreview(rows, policy, history = rows) {
    if (!policy?.version || !policy.source_reference || !day(policy.from) || !day(policy.to) || policy.from > policy.to ||
      !Array.isArray(policy.cohort) || !policy.cohort.length || policy.cohort.some(k => !DIMENSIONS.includes(k)) || !Number.isInteger(policy.minimum_history) || policy.minimum_history < 1 ||
      !['shared', 'none'].includes(policy.ties) || !WINDOWS.includes(policy.improvement_months)) throw Error('Complete explicit preview policy required');
    for (const key of ['attendance', 'first', 'second', 'third', 'most_improved']) if (number(policy[key]) === null || number(policy[key]) < 0) throw Error('Explicit non-negative points required');
    const selected = filter(rows, { from: policy.from, to: policy.to }, policy.to).filter(eligible);
    const cohorts = new Map();
    for (const r of selected) {
      const key = JSON.stringify([r.event_key, policy.cohort.map(k => r[k]), comparable(r)]);
      const list = cohorts.get(key) || []; list.push(r); cohorts.set(key, list);
    }
    const output = [];
    for (const [key, list] of cohorts) {
      // Multiple results for a member/cohort must be resolved before awarding event points.
      if (new Set(list.map(r => r.member_number)).size !== list.length) { output.push({ cohort: key, status: 'Review multiple member results', points: null }); continue; }
      const ranked = list.filter(r => measure(r, policy.metric) !== null).sort((a, b) => measure(b, policy.metric) - measure(a, policy.metric));
      const improvements = ranked.map(r => improvement(r, history, policy.improvement_months, policy.metric, policy.minimum_history));
      const best = Math.max(...improvements.map(r => r.difference ?? -Infinity));
      for (const r of ranked) {
        const value = measure(r, policy.metric), rank = 1 + ranked.filter(p => measure(p, policy.metric) > value).length;
        const tied = ranked.filter(p => measure(p, policy.metric) === value).length > 1;
        const change = improvements.find(p => p.result_id === r.result_id);
        const improvedTies = improvements.filter(p => p.difference === best).length > 1;
        const placing = tied && policy.ties === 'none' ? 0 : [0, policy.first, policy.second, policy.third][rank] || 0;
        const most = best > 0 && change.difference === best && (!improvedTies || policy.ties === 'shared') ? policy.most_improved : 0;
        output.push({ result_id: r.result_id, member_number: r.member_number, cohort: key, rank, tied,
          breakdown: { attendance: policy.attendance, placing, most_improved: most }, points: policy.attendance + placing + most,
          improvement: change, rule_version: policy.version, status: 'Unpublished policy preview' });
      }
    }
    return output;
  }
  root.QuiverLab = { VERSION, WINDOWS, DIMENSIONS, day, number, monthsBefore, normalize, eligible, comparable, measure, filter, group, improvement, firstSeen, league, resolveMapping, gmbHypothesis, handicapCutoff, handicapPreview, pointsPreview };
})(globalThis);
