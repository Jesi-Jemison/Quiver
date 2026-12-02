(function (root) {
  'use strict';
  const PAGES = { imports: 'Refresh & data checks', performance: 'Performance', league: 'League attendance', awards: 'Awards', handicaps: 'Club points', rules: 'Weightings' };
  async function render(ctx) {
    const { state, content, esc, rpc, notify } = ctx, L = root.QuiverLab;
    if (!state.session || !['organizer', 'data_mage'].includes(state.currentRole) || state.data.localMode) {
      content.innerHTML = '<h1>Club lab</h1><p>Organiser or Data Mage sign-in required.</p>'; return;
    }
    const section = state.view.replace('lab-', ''), title = PAGES[section];
    if (!title) return;
    if(section==='rules'){await root.QuiverWeightingsWorkspace.render(ctx);return;}
    if(section==='handicaps'){await root.QuiverClubPointsWorkspace.render(ctx);return;}
    let cancelled = () => state.view !== 'lab-' + section;
    content.innerHTML = '<h1>' + esc(title) + '</h1><p role="status">Loading private evidence.</p>';
    async function load(kind, from = null, to = null) {
      const rows = []; let offset = 0;
      do {
        const page = await rpc('quiver_lab_read', { p_kind: kind, p_from: from, p_to: to, p_offset: offset });
        if (cancelled()) return [];
        rows.push(...page.rows); offset = page.next_offset;
        if (rows.length > 100000) throw Error('Narrow the date range');
      } while (offset !== null);
      return rows;
    }
    const table = (rows, columns) => '<div class="table-scroll"><table><thead><tr>' + columns.map(([k, label]) => '<th>' + esc(label || k) + '</th>').join('') + '</tr></thead><tbody>' + rows.map(r => '<tr>' + columns.map(([k]) => '<td>' + esc(r[k] === null || r[k] === undefined ? 'Review / missing' : typeof r[k] === 'object' ? JSON.stringify(r[k]) : String(r[k])) + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>';
    const details = (label, data) => '<details><summary>' + esc(label) + '</summary><pre>' + esc(JSON.stringify(data, null, 2)) + '</pre></details>';
    const shell = body => '<div class="page-head"><div><div class="eyebrow">Private club pilot</div><h1>' + esc(title) + '</h1><p>Evidence and unpublished policy previews. Official awards require recorder validation.</p></div></div><nav class="lab-tabs" aria-label="Club lab sections">' + Object.entries(PAGES).map(([key, name]) => '<button class="secondary-button" data-action="view" data-view="lab-' + key + '" ' + (key === section ? 'aria-current="page"' : '') + '>' + esc(name) + '</button>').join('') + '</nav>' + body;
    const button = '<button class="primary-button">Save private preview draft</button>';
    const evidenceFields = '<label>Source evidence<input name="source" required minlength="8"></label><label>Reason<textarea name="reason" required minlength="8"></textarea></label>';
    try {
      if (section === 'performance') {
        const cutoff = L.day(state.data.meta?.snapshot_through) || new Intl.DateTimeFormat('en-CA', { timeZone: 'Australia/Sydney', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
        const from = L.monthsBefore(cutoff, 12), rows = await load('results', from, cutoff); if (cancelled()) return;
        const normalized = rows.map(L.normalize);
        content.innerHTML = shell('<section class="panel"><p>Cutoff: ' + esc(cutoff) + '. Trailing 12 calendar months, inclusive. Categories are those recorded at the shoot. Unknown discipline, face or distance stays unresolved.</p><form id="lab-filters" class="lab-form"><label>From<input name="from" type="date" value="' + from + '" required></label><label>To<input name="to" type="date" max="' + cutoff + '" value="' + cutoff + '" required></label>' + L.DIMENSIONS.map(k => '<label>' + esc(k.replaceAll('_', ' ')) + '<select name="' + k + '"><option>All</option>' + [...new Set(normalized.map(r => String(r[k] ?? 'Unknown')))].sort().map(v => '<option>' + esc(v) + '</option>').join('') + '</select></label>').join('') + '<label>Metric<select name="metric"><option value="score">Raw score, same round cohort</option><option value="average_arrow">Verified average arrow, same round cohort</option><option value="rating">Verified comparable rating</option></select></label><label>Group first<select name="group1">' + L.DIMENSIONS.map(k => '<option>' + k + '</option>').join('') + '</select></label><label>Then group<select name="group2"><option value="">None</option>' + L.DIMENSIONS.map(k => '<option>' + k + '</option>').join('') + '</select></label><button class="primary-button">Apply filters</button></form><div id="lab-performance" aria-live="polite"></div></section>');
        let allRows = rows;
        const show = () => { const form = content.querySelector('#lab-filters'), f = Object.fromEntries(new FormData(form)), selected = L.filter(allRows, f, cutoff), groups = L.group(selected, [...new Set([f.group1, f.group2].filter(Boolean))], f.metric);
          content.querySelector('#lab-performance').innerHTML = '<p>' + selected.length + ' distinct results; ' + new Set(selected.map(r => r.member_number)).size + ' members. Eligible sample counts appear per comparable cohort.</p>' + table(groups, [['group', 'Groups'], ['comparison_key', 'Comparison key'], ['mean', 'Mean'], ['samples', 'Eligible results'], ['members', 'Members']]); };
        content.querySelector('#lab-filters').addEventListener('submit', async e => { e.preventDefault(); try { const f = Object.fromEntries(new FormData(e.target)); allRows = await load('results', f.from, f.to); if (!cancelled()) show(); } catch (e) { notify(e.message); } }); show();
      } else if (section === 'imports') {
        const [runs, quality] = await Promise.all([load('runs'), load('quality')]); if (cancelled()) return;
        content.innerHTML = shell('<section class="panel"><h2>Request a source refresh</h2><p>Requests enter the private worker queue. Collection does not publish changes to the dashboard. A separately configured worker must be running.</p><form id="lab-refresh" class="lab-form"><label>Scope<select name="mode"><option value="latest-three">Latest three recorded events</option><option value="incomplete">Incomplete stored events</option><option value="reconcile">Reconciliation</option></select></label><button class="primary-button">Queue source review</button></form><div id="lab-run-id" role="status"></div><button class="secondary-button" id="lab-monitor">Refresh run status</button><div id="lab-runs">' + table(runs, [['run_id', 'Run ID'], ['status', 'Status'], ['attempts', 'Attempts'], ['created_at', 'Requested'], ['finished_at', 'Finished'], ['error_code', 'Error'], ['report', 'Summary']]) + '</div></section><section class="panel"><h2>Source review exceptions</h2><p>' + quality.length + ' private review records. An empty extraction is never treated as proof of zero results.</p>' + details('Review evidence', quality) + '<button class="secondary-button" id="lab-export">Download private exceptions JSON</button></section>');
        content.querySelector('#lab-refresh').addEventListener('submit', async e => { e.preventDefault(); try { const run = await rpc('quiver_ingest_request', { p_scope: Object.fromEntries(new FormData(e.target)) }, true); if (!cancelled()) content.querySelector('#lab-run-id').textContent = 'Queued run ' + run + '. Refresh to monitor progress.'; } catch (e) { notify(e.message); } });
        content.querySelector('#lab-monitor').addEventListener('click', async () => { try { const updated = await load('runs'); if (!cancelled()) content.querySelector('#lab-runs').innerHTML = table(updated, [['run_id', 'Run ID'], ['status', 'Status'], ['report', 'Summary']]); } catch (e) { notify(e.message); } });
        content.querySelector('#lab-export').addEventListener('click', () => { const u = URL.createObjectURL(new Blob([JSON.stringify(quality, null, 2)], { type: 'application/json' })), a = document.createElement('a'); a.href = u; a.download = 'quiver-private-exceptions.json'; a.click(); setTimeout(() => URL.revokeObjectURL(u), 1000); });
      } else if (section === 'league') {
        const [events, cards] = await Promise.all([load('events'), load('cards')]); if (cancelled()) return;
        const members = [...new Set(cards.map(c => c.member_number))];
        const end = L.day(state.data.meta?.snapshot_through) || new Date().toISOString().slice(0, 10), start = end.slice(0, 4) + '-01-01';
        const previews = members.map(member => ({ member, first_seen: L.firstSeen(cards.filter(c => c.member_number === member)), ...L.league(member, cards, events, { from: start, to: end }) }));
        content.innerHTML = shell('<section class="panel"><h2>Confirmed shooting history</h2><p>Preview period ' + start + ' through ' + end + '. One positive, reconciled complete card per distinct reviewed league event. Five-shoot markers remain previews pending season and partial-card policy approval.</p>' + table(previews, [['member', 'Member'], ['first_seen', 'First confirmed non-zero card'], ['count', 'League shoots'], ['fifth_shoot', 'Fifth shoot'], ['policy_status', 'Policy']]) + '</section><section class="panel"><h2>Event master list</h2>' + table(events, [['event_date', 'Date'], ['event_name', 'Event'], ['league_status', 'League status']]) + '<form id="lab-event-review" class="lab-form"><label>Event<select name="event">' + events.map(e => '<option value="' + esc(e.event_key) + '">' + esc(e.event_date + ' ' + e.event_name) + '</option>').join('') + '</select></label><label>Status<select name="status"><option>unreviewed</option><option>league</option><option>non-league</option></select></label>' + evidenceFields + '<button class="primary-button">Save reviewed event flag</button></form></section>');
        content.querySelector('#lab-event-review').addEventListener('submit', async e => { e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)), event = events.find(e => e.event_key === f.event); try { await rpc('quiver_lab_review_event', { p_event: f.event, p_status: f.status, p_expected: event.review_version || null, p_reason: f.reason, p_source: f.source }, true); await render(ctx); } catch (e) { notify(e.message); } });
      } else if (section === 'awards') {
        const cutoff = L.day(state.data.meta?.snapshot_through), rows = await load('results', cutoff ? L.monthsBefore(cutoff, 12) : null, cutoff); if (cancelled()) return;
        content.innerHTML = shell('<section class="panel"><h2>Imported award and classification evidence</h2><p>Raw source values are retained. A rating-equivalent threshold does not confer a classification. Qualifying count, event eligibility, claims, approval and issue evidence require recorder review.</p>' + table(rows.map(r => ({ ...r, assigned_category: [r.class_name, r.gender, r.division].filter(Boolean).join(' / ') })), [['event_date', 'Date'], ['member_name', 'Archer'], ['assigned_category', 'Recorded category'], ['round_name', 'Round'], ['rating', 'Raw rating'], ['gmb_percent', 'Raw %GMB'], ['classification', 'Imported classification']]) + '</section><section class="panel"><h2>%GMB display hypothesis</h2><form id="lab-gmb" class="lab-form"><label>Positive source rating<input name="rating" type="number" min="0" step="any" required></label><label>Category GMB rating threshold<input name="threshold" type="number" min="0.01" step="any" required></label><button class="secondary-button">Preview hypothesis</button></form><div id="lab-gmb-value" role="status"></div><p>AA Schedule 4A.1 reference only. Clout and unsupported disciplines need their own rules. No claims are submitted.</p></section>');
        content.querySelector('#lab-gmb').addEventListener('submit', e => { e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)); content.querySelector('#lab-gmb-value').textContent = JSON.stringify(L.gmbHypothesis(f.rating, f.threshold)); });
      }

    } catch (e) { if (!cancelled()) content.innerHTML = shell('<section class="panel"><p>The private pilot is unavailable. Apply its reviewed migration to the test database before using these sections.</p><p>' + esc(e.message) + '</p></section>'); }
  }
  root.QuiverLabWorkspace = { render, PAGES };
})(globalThis);
