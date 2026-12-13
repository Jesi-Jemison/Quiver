/* Shared, deterministic calculations. Raw source values are never mutated. */
(function (root) {
  'use strict';
  const VERSION = 'quiver-intelligence-1';
  function attendanceDates(rows) {
    const registered = rows.map(r=>day(r.event_date)).filter(Boolean).sort();
    const attended = rows.filter(r=>Number(r.score)>0).map(r=>day(r.event_date)).filter(Boolean).sort();
    return {firstSeen:attended[0]||null,lastSeen:attended.at(-1)||null,
      firstRegistration:registered[0]||null,lastRegistration:registered.at(-1)||null};
  }
  function day(value) {
    const text = String(value || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return '';
    const parsed = new Date(text + 'T00:00:00Z');
    return Number.isFinite(+parsed) && parsed.toISOString().slice(0, 10) === text ? text : '';
  }
  function previousYear(value) {
    const end = day(value); if (!end) return '';
    const y = Number(end.slice(0, 4)) - 1, m = Number(end.slice(5, 7));
    const d = Math.min(Number(end.slice(8, 10)), new Date(Date.UTC(y, m, 0)).getUTCDate());
    return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  }
  function membership(first, last) {
    first = day(first); last = day(last);
    if (!first || !last || first > last) return { days: null, label: 'Not recorded' };
    const days = Math.round((Date.parse(last) - Date.parse(first)) / 86400000) + 1;
    return { days, label: days === 1 ? '1 day (same day)' : `${days.toLocaleString('en-AU')} days` };
  }
  function changeDateFilter(current, key, value) {
    const next = { year: 'All', from: '', to: '', class_name: 'All', division: 'All', gender: 'All', ...current };
    if (key === 'year') {
      if (value === 'Custom') return { ...next, year: 'Custom' };
      if (value === 'All') return { ...next, year: 'All', from: '', to: '' };
      if (!/^\d{4}$/.test(value)) throw Error('Choose a calendar year.');
      return { ...next, year: value, from: value + '-01-01', to: value + '-12-31' };
    }
    next[key] = value;
    if (key === 'from' || key === 'to') {
      if (value && !day(value)) throw Error('Choose a valid date.');
      next.year = !next.from && !next.to ? 'All' : 'Custom';
      if (next.from && next.to && next.from > next.to) throw Error('The start date must be on or before the end date.');
    }
    return next;
  }
  function uniqueRows(rows, key = 'result_id') {
    const seen = new Set(); return rows.filter(row => {
      // Rows without an ID cannot safely be collapsed merely because scores agree.
      if (!row[key]) return true;
      if (seen.has(row[key])) return false;
      seen.add(row[key]); return true;
    });
  }
  function aggregate(rows) {
    let arrows = 0, points = 0; const members = new Set();
    for (const r of uniqueRows(rows)) {
      const n = Number(r.verified_arrows), p = Number(r.verified_arrow_points);
      if (Number(r.score) > 0 && n > 0 && r.verified_arrow_points !== null && r.verified_arrow_points !== undefined && r.verified_arrow_points !== '' && Number.isFinite(p) && p >= 0 && p <= n * 10) {
        arrows += n; points += p; members.add(String(r.member_number));
      }
    }
    return { arrows, points, members: members.size, average: arrows ? points / arrows : null };
  }
  function comparison(rows, member, filters = {}) {
    const f = { year: 'All', division: 'All', class_name: 'All', ...filters };
    const population = uniqueRows(rows).filter(r => ['division', 'class_name'].every(k => f[k] === 'All' || String(r[k] || 'Unspecified') === f[k]));
    const baseline = aggregate(population); // Year intentionally does not constrain this baseline.
    const period = population.filter(r => f.year === 'All' || day(r.event_date).slice(0, 4) === f.year);
    const own = uniqueRows(period.filter(r => String(r.member_number) === String(member) && Number(r.score) > 0 && Number(r.verified_arrows) > 0))
      .sort((a, b) => String(a.event_date).localeCompare(String(b.event_date))).slice(-18);
    const points = own.map(r => ({ date: r.event_date, event: r.event_name, round: r.round_name, member: aggregate([r]).average,
      club: aggregate(period.filter(p => p.event_key === r.event_key && p.round_name === r.round_name && p.division === r.division && p.class_name === r.class_name)).average }));
    return { baseline, period: aggregate(period), points: points.filter(p => p.member !== null && p.club !== null) };
  }
  function arrow(value) {
    const mark = String(value ?? '').trim().toUpperCase();
    if (mark === 'M') return { mark, points: 0 };
    if (mark === 'X') return { mark, points: 10 };
    return /^(?:[0-9]|10)$/.test(mark) ? { mark, points: Number(mark) } : null;
  }
  function reconcile(results, cards, ends) {
    const reports = [], resultRows = uniqueRows(results), cardRows = uniqueRows(cards, 'card_id');
    for (const c of cardRows) {
      const items = uniqueRows(ends.filter(e => e.card_id === c.card_id), 'end_id');
      const rounds = new Set([...items.map(e => e.round_name), ...resultRows.filter(r => r.event_key === c.event_key && r.member_number === c.member_number).map(r => r.round_name)]);
      for (const round of rounds) {
        const expanded = items.filter(e => e.round_name === round), relevant = resultRows.filter(r => r.event_key === c.event_key && r.member_number === c.member_number && r.round_name === round);
        let arrows = 0, points = 0, blanks = 0, unknown = 0, misses = 0, xs = 0, unverified = 0;
        for (const e of expanded) {
          if (String(e.verification).toLowerCase() !== 'verified') { unverified++; continue; }
          for (let i = 1; i <= 6; i++) {
            const value = e['arrow_' + i], a = arrow(value);
            if (!a) { if (String(value ?? '').trim()) unknown++; else blanks++; continue; }
            arrows++; points += a.points; if (a.mark === 'M') misses++; if (a.mark === 'X') xs++;
          }
        }
        const summary = aggregate(relevant), conflicts = [];
        if (!arrows || !relevant.some(r => Number(r.score) > 0)) conflicts.push('No attended result with recorded verified arrows');
        if (relevant.length !== 1) conflicts.push(relevant.length ? 'Duplicate or mixed result rounds' : 'No matching result summary');
        if (unknown || unverified) conflicts.push('Unknown or unverified arrows');
        if (arrows !== summary.arrows || points !== summary.points) conflicts.push('Expanded arrows differ from verified summary');
        if (relevant.length === 1 && Number(relevant[0].score) !== points) conflicts.push('Expanded points differ from official total');
        if (new Set(relevant.map(r => r.division)).size > 1) conflicts.push('Mixed bow types');
        reports.push({ card_id: c.card_id, member_number: c.member_number, event_key: c.event_key, round, arrows, points, blanks, unknown, misses, xs, unverified,
          summary_arrows: summary.arrows, summary_points: summary.points, average: arrows ? points / arrows : null, status: conflicts.length ? 'review' : 'reconciled', conflicts });
      }
    }
    return reports;
  }
  function canonicalSource(value) {
    try {
      const u = new URL(value); if (u.protocol !== 'https:' || !/^(www\.)?archersdiary\.com$/i.test(u.hostname)) return '';
      u.hostname = 'archersdiary.com'; u.hash = ''; u.pathname = u.pathname.toLowerCase();
      const params = [...u.searchParams].map(([k, v]) => [k.toLowerCase(), v]).filter(([k]) => !k.startsWith('utm_')).sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1]));
      u.search = ''; for (const [k, v] of params) u.searchParams.append(k, v);
      return u.href;
    } catch { return ''; }
  }
  function matchCandidate(issue, events, members, cards, sources = [], aliases = []) {
    const source = canonicalSource(issue.scorecard_url), conflicts = [], reasons = [];
    if (!source) conflicts.push('Missing or unsupported source URL');
    const evidence = sources.filter(s => canonicalSource(s.source_url) === source || canonicalSource(s.final_url) === source || (s.related_urls || []).some(u => canonicalSource(typeof u === 'string' ? u : u.url) === source));
    const eventMatches = events.filter(e => evidence.some(s => s.event_id && s.event_id === e.event_id) || (issue.event_id && issue.event_id === e.event_id));
    const memberMatches = members.filter(m => String(m.member_number) === String(issue.member_number || '') || aliases.some(a => a.member_number === m.member_number && a.source_alias === issue.member_name));
    if (eventMatches.length === 1) reasons.push('Exact source event ID'); else conflicts.push(eventMatches.length ? 'Source event ID collision' : 'No exact source event match');
    if (memberMatches.length === 1) reasons.push('Exact member ID or reviewed source alias'); else conflicts.push(memberMatches.length ? 'Member alias collision' : 'Member requires manual identification');
    if (eventMatches.length === 1 && day(issue.event_date) && day(issue.event_date) !== day(eventMatches[0].event_date)) conflicts.push('Source date conflicts with event date');
    const duplicate = source && cards.some(c => [c.scorecard_url, ...(c.scorecard_urls || [])].some(u => canonicalSource(u) === source));
    if (duplicate) conflicts.push('Source is already linked to a stored scorecard');
    return { source, event: eventMatches.length === 1 ? eventMatches[0] : null, member: memberMatches.length === 1 ? memberMatches[0] : null,
      confidence: conflicts.length ? 'manual review' : 'exact evidence', reasons, conflicts, duplicate: Boolean(duplicate), algorithm_version: VERSION };
  }
  function weighted(row, config) {
    const raw = Number(row.score);
    const dimensions = ['round_name', 'distance', 'competition_division', 'class_name', 'bow_type', 'arrow_count', 'target_face'];
    if (!config?.enabled || !config.source_reference || !config.reason || !day(config.effective_from) || !day(row.event_date) || day(row.event_date) < config.effective_from || (config.effective_to && row.event_date > config.effective_to)) return null;
    if (dimensions.some(k => String(row[k] ?? '') !== String(config.dimensions?.[k] ?? ''))) return null;
    const coefficient = Number(config.coefficient), maximum = Number(config.round_maximum);
    if (!Number.isFinite(raw) || !Number.isFinite(coefficient) || coefficient <= 0 || !(maximum > 0) || raw < 0 || raw > maximum) return null;
    return { raw_score: raw, weighted_points: raw * coefficient, maximum, coefficient, version: config.config_id, denominator: maximum,
      explanation: `${raw} raw points x ${coefficient}; maximum ${maximum}; ${config.source_reference}` };
  }
  function classifications(rows, mappings = []) {
    mappings = effectiveVersions(mappings, 'mapping_id');
    return rows.map(r => {
      const matches = mappings.filter(m => m.enabled && m.event_key === r.event_key && m.round_name === r.round_name && day(r.event_date) >= m.effective_from && (!m.effective_to || day(r.event_date) <= m.effective_to));
      return { ...r, bow_type: r.division || 'Unspecified', competition_division: matches.length === 1 ? matches[0].competition_division : null,
        classification_version: matches.length === 1 ? matches[0].mapping_id : null,
        classification_conflict: matches.length > 1 ? 'Conflicting mappings' : !matches.length ? 'Competition division not assigned' : null };
    });
  }
  function effectiveVersions(versions, key) {
    return versions.filter(v => v.enabled).map(v => {
      const successor = versions.find(s => s.supersedes === v[key]);
      if (!successor) return { ...v };
      const until = new Date(successor.effective_from + 'T00:00:00Z'); until.setUTCDate(until.getUTCDate() - 1);
      const end = until.toISOString().slice(0, 10);
      return { ...v, effective_to: !v.effective_to || end < v.effective_to ? end : v.effective_to };
    }).filter(v => !v.effective_to || v.effective_to >= v.effective_from);
  }
  function additionalMilestoneEvidence(data) {
    const output = [], rules = new Map((data.milestone_catalogue || []).map(r => [Number(String(r.milestone_id).replace('SWFA-', '')), r]));
    const through = data.meta?.snapshot_through || '9999-12-31';
    const results = uniqueRows(data.results || []).filter(r => Number(r.score) > 0 && day(r.event_date) && r.event_date <= through);
    const cards = uniqueRows(data.scorecards || [], 'card_id'), ends = uniqueRows(data.ends || [], 'end_id');
    const reconciliation = reconcile(results, cards, ends);
    function add(id, member, date, evidence) {
      const rule = rules.get(id); if (!rule) return;
      output.push({ milestone_id: rule.milestone_id, member_number: String(member), milestone_name: rule.milestone_name, occurrence_date: date,
        status: 'Provisional calculation', calculation_version: VERSION, calculation_source: evidence });
    }
    const byMember = new Map();
    for (const r of results) { const rows = byMember.get(r.member_number) || []; rows.push(r); byMember.set(r.member_number, rows); }
    for (const [member, rows] of byMember) {
      rows.sort((a, b) => a.event_date.localeCompare(b.event_date));
      const years = new Set(), rounds = new Set(); let verifiedEnds = 0;
      const seenEvents = new Set();
      for (const r of rows) {
        const year = r.event_date.slice(0, 4);
        if (!years.has(year)) { add(13, member, r.event_date, 'First positive result of the calendar year'); years.add(year); }
        if (r.round_name && !rounds.has(r.round_name)) { add(19, member, r.event_date, 'First recorded positive result for this round format'); rounds.add(r.round_name); }
        const key = r.event_key + '|' + r.round_name;
        if (!seenEvents.has(key) && rows.filter(p => p.event_key === r.event_key && p.round_name === r.round_name).length === 1) {
          seenEvents.add(key); verifiedEnds += Math.max(0, Number(r.verified_ends) || 0);
          for (let id = 31; id <= 34; id++) if (rules.get(id) && verifiedEnds >= Number(rules.get(id).threshold)) add(id, member, r.event_date, 'Verified completed-end counts from unique result summaries');
        }
      }
      // A 10-point mark is unambiguous. X-scored and gold-zone achievements stay
      // pending until target-face/format definitions explicitly validate them.
      let tens = 0; const yearlyTens = new Map();
      const memberCards = cards.filter(c => c.member_number === member).sort((a, b) => String(a.event_date).localeCompare(String(b.event_date)));
      for (const c of memberCards) {
        if (!day(c.event_date) || c.event_date > through) continue;
        let eventTens = 0;
        const eligibleRounds = new Set(reconciliation.filter(v => v.member_number === member && v.event_key === c.event_key && v.status === 'reconciled').map(v => v.round));
        for (const e of ends.filter(e => e.card_id === c.card_id && e.verification === 'Verified' && eligibleRounds.has(e.round_name))) {
          for (let i = 1; i <= 6; i++) if (arrow(e['arrow_' + i])?.points === 10) eventTens++;
        }
        tens += eventTens; const year = c.event_date.slice(0, 4), seasonTens = (yearlyTens.get(year) || 0) + eventTens; yearlyTens.set(year, seasonTens);
        for (const id of [41, 43, 44, 45]) if (rules.get(id) && tens >= Number(rules.get(id).threshold)) add(id, member, c.event_date, 'Reconciled verified marks scoring ten; X retains its mark and scores ten');
        if (rules.get(58) && eventTens >= Number(rules.get(58).threshold)) add(58, member, c.event_date, 'Reconciled ten-point marks at one shoot');
        if (rules.get(60) && seasonTens >= Number(rules.get(60).threshold)) add(60, member, c.event_date, 'Reconciled ten-point marks within calendar year');
      }
      // Comparable-round PB/improvement rules require reconciled complete rounds
      // AND an approved scoring config. Missing configuration yields no award.
      const configs = effectiveVersions(data.scoring_versions || [], 'config_id');
      const classified = classifications(rows, data.classification_versions || []);
      const groups = new Map();
      for (const r of classified) {
        if (!reconciliation.some(v => v.member_number === member && v.event_key === r.event_key && v.round === r.round_name && v.status === 'reconciled')) continue;
        const cardIds = new Set(cards.filter(c => c.member_number === member && c.event_key === r.event_key).map(c => c.card_id));
        const items = ends.filter(e => cardIds.has(e.card_id) && e.round_name === r.round_name), distances = new Set(items.map(e => e.distance)), faces = new Set(items.map(e => e.target));
        const performance = { ...r, arrow_count: r.verified_arrows, distance: distances.size === 1 ? items[0]?.distance : null, target_face: faces.size === 1 ? items[0]?.target : null };
        const matches = configs.filter(c => weighted(performance, c)); if (matches.length !== 1) continue;
        const config = matches[0], key = JSON.stringify(config.dimensions), list = groups.get(key) || []; list.push({ ...r, maximum: Number(config.round_maximum) }); groups.set(key, list);
      }
      for (const list of groups.values()) {
        let best = null, previous = null, pbs = 0, streak = 0;
        for (const r of list) {
          if (previous) {
            const improvement = (Number(r.score) - Number(previous.score)) / r.maximum * 100;
            if (improvement > 0) { add(65, member, r.event_date, 'Completed comparable score exceeds previous'); streak++; }
            else streak = 0;
            for (const id of [69, 70, 71]) if (rules.get(id) && improvement >= Number(rules.get(id).threshold)) add(id, member, r.event_date, 'Percentage-point change / approved round maximum');
            for (const id of [110, 111, 112]) if (rules.get(id) && streak >= Number(rules.get(id).threshold)) add(id, member, r.event_date, 'Consecutive improvements in completed comparable rounds');
          }
          if (best !== null && Number(r.score) > best) {
            pbs++; add(72, member, r.event_date, 'New PB above an earlier complete comparable round');
            for (const id of [61, 62, 63, 64]) if (rules.get(id) && pbs >= Number(rules.get(id).threshold)) add(id, member, r.event_date, 'Comparable completed-round PB count');
          }
          best = Math.max(best ?? 0, Number(r.score)); previous = r;
        }
      }
    }
    // One earliest qualifying occurrence per member/rule in the runtime overlay.
    const unique = new Map(); for (const e of output) { const key = e.member_number + '|' + e.milestone_id, prior = unique.get(key); if (!prior || e.occurrence_date < prior.occurrence_date) unique.set(key, e); }
    return [...unique.values()];
  }
  function milestoneAudit(data, evidence = []) {
    const rows = uniqueRows(data.results || []), ends = uniqueRows(data.ends || [], 'end_id');
    const supported = id => id <= 12 || [13, 14, 15, 16, 17, 18, 19].includes(id) || (id >= 21 && id <= 40) || [41, 43, 44, 45, 58, 60, 61, 62, 63, 64, 65, 69, 70, 71, 72, 107, 108, 109, 110, 111, 112].includes(id);
    const verified = ends.filter(e => String(e.verification).toLowerCase() === 'verified');
    const arrowCount = verified.reduce((n, e) => n + [1, 2, 3, 4, 5, 6].filter(i => arrow(e['arrow_' + i])).length, 0);
    return (data.milestone_catalogue || []).map(rule => {
      const id = Number(String(rule.milestone_id).replace('SWFA-', '')), count = new Set(evidence.filter(e => e.milestone_id === rule.milestone_id).map(e => e.member_number)).size;
      const needsArrows = /arrow|end|gold|X-ring|comparable/i.test(rule.required_data + ' ' + rule.unlock_rule), implemented = supported(id);
      const comparable = (id >= 61 && id <= 80) || (id >= 110 && id <= 112);
      const reason = count ? null : !implemented ? (/gold|X-ring|complete end|half-round|scoring format/i.test(rule.unlock_rule) ? 'Awaiting validated scoring-format/target-face definition and complete source evidence' : 'Awaiting approved comparable group, standings or eligibility definition') : comparable && !(data.scoring_versions || []).some(c => c.enabled) ? 'No approved scoring-format configuration for complete comparable rounds' : needsArrows && !arrowCount ? 'No validated expanded arrows loaded for this calculation' : !rows.some(r => Number(r.score) > 0) ? 'No positive result coverage' : 'No member meets the threshold in the available source coverage';
      return { milestone_id: rule.milestone_id, name: rule.milestone_name, implementation_status: implemented ? 'implemented; provisional pending club validation' : 'pending definition or coverage',
        required_inputs: rule.required_data, qualifying_members: count, source_coverage: { result_rows: rows.length, expanded_ends: ends.length, verified_ends: verified.length, arrows: arrowCount }, zero_reason: reason, calculation_version: VERSION };
    });
  }

  // Elapsed observed tenure: first positive result across all history, active cohort per selection.
  function annualObservedTenure(rows, options = {}) {
    const asOf=day(options.asOf);
    if(!asOf)throw Error('An explicit valid as-of date is required');
    for(const key of ['from','to','through'])if(options[key]&&!day(options[key]))throw Error('Invalid tenure '+key+' date');
    const cutoff=[asOf,options.to,options.through].filter(Boolean).sort()[0];
    const from=options.from||'0001-01-01';
    if(from>cutoff)return [];
    const first=new Map(),active=new Map();
    for(const row of rows){
      const date=day(row.event_date),member=String(row.member_number??'').trim(),score=Number(row.score);
      if(!date||!member||!Number.isFinite(score)||score<=0||date>cutoff)continue;
      if(!first.has(member)||date<first.get(member))first.set(member,date);
      if(date<from||options.matches&&!options.matches(row))continue;
      const year=Number(date.slice(0,4));if(!active.has(year))active.set(year,new Set());active.get(year).add(member);
    }
    if(!active.size)return [];
    const firstYear=options.from?Number(from.slice(0,4)):Math.min(...active.keys());
    const lastYear=Number(cutoff.slice(0,4)),out=[];
    for(let year=firstYear;year<=lastYear;year++){
      const end=[year+'-12-31',cutoff].sort()[0],members=active.get(year)||new Set();
      const totalDays=[...members].reduce((sum,id)=>sum+(Date.parse(end+'T00:00:00Z')-Date.parse(first.get(id)+'T00:00:00Z'))/86400000,0);
      const meanDays=members.size?totalDays/members.size:null;
      out.push({year,cutoff:end,member_count:members.size,mean_days:meanDays,mean_years:meanDays===null?null:meanDays/365.2425,rule_version:'observed-tenure-v1'});
    }
    return out;
  }

  const api = { VERSION, annualObservedTenure, attendanceDates, day, previousYear, membership, changeDateFilter, uniqueRows, aggregate, comparison, arrow, reconcile, canonicalSource, matchCandidate, weighted, classifications, effectiveVersions, milestoneAudit, additionalMilestoneEvidence };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.QuiverIntelligence = api;
})(globalThis);
