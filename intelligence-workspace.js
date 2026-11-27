/* Private workspace. All mutations use the reviewed RPC, never REST writes. */
(function (root) {
  'use strict';
  async function render(ctx) {
    const { state, content, esc, number, dateLabel, rpc, loadTable, review, notify } = ctx;
    if (!state.isDataMage || !state.session || state.data.localMode) { content.innerHTML = '<h1>Data intelligence</h1><p>Sign in as a Data Mage to review source links and calculation changes.</p>'; return; }
    content.innerHTML = '<h1>Data intelligence</h1><p role="status">Loading the private source review workspace.</p>';
    let queue, members, events, results, catalogue, stored;
    try {
      [queue, members, events, results, catalogue, stored] = await Promise.all([rpc('quiver_intelligence_queue', {}), loadTable('quiver_members'), loadTable('quiver_events'), loadTable('quiver_results'), loadTable('quiver_milestone_catalogue'), loadTable('quiver_milestones')]);
    } catch (e) { content.innerHTML = '<h1>Data intelligence</h1><div class="callout">The data intelligence migrations must be applied to the review database before this workspace can make changes. ' + esc(e.message) + '</div>'; return; }
    const select = (name, rows, value, label, selected = '') => '<label>' + esc(label) + '<select required name="' + name + '"><option value="">Choose ' + esc(label.toLowerCase()) + '</option>' + rows.map(r => '<option value="' + esc(r[value]) + '" ' + (String(r[value]) === String(selected) ? 'selected' : '') + '>' + esc(r.name || r.event_name || r[value]) + (r.event_date ? ' (' + esc(r.event_date) + ')' : '') + '</option>').join('') + '</select></label>';
    const detail = (label, value) => '<details><summary>' + esc(label) + '</summary><pre>' + esc(JSON.stringify(value, null, 2)) + '</pre></details>';
    const candidates = queue.candidates || [], mapping = queue.classifications || [], scoring = queue.scoring || [];
    const audit = root.QuiverIntelligence.milestoneAudit({ results, milestone_catalogue: catalogue }, stored);
    const candidatesHtml = candidates.map((c, i) => {
      const q = c.issue, a = c.assignment, candidate = c.candidate_events?.length === 1 ? c.candidate_events[0] : null;
      const warnings = [c.duplicate ? 'Duplicate: already linked to a stored scorecard. Edit its existing record through Database review.' : '', c.candidate_events?.length !== 1 ? 'Event is ambiguous or has no exact source ID match.' : '', q.event_date && candidate && candidate.event_date !== q.event_date ? 'Source date differs from the proposed event date.' : '', !c.candidate_member ? 'Member requires manual identification.' : ''].filter(Boolean);
      return '<article class="intelligence-candidate"><h3>' + esc(q.member_name || 'Unidentified archer') + ' - ' + dateLabel(q.event_date) + '</h3><p>Source issue ' + esc(q.issue_id) + '. Confidence: ' + esc(c.confidence) + '.</p><a target="_blank" rel="noopener noreferrer" href="' + esc(root.QuiverIntelligence.canonicalSource(q.scorecard_url)) + '">Open original scorecard</a><p>' + esc(warnings.join(' ')) + '</p>' + detail('Source evidence and current assignment', { original_issue: q, provenance: c.source_evidence, assignment: a, fingerprint: c.source_fingerprint, algorithm: c.algorithm_version }) +
        '<form class="intelligence-form" data-match-index="' + i + '">' + select('event_key', events, 'event_key', 'Event', a?.event_key || candidate?.event_key) + '<label>Event date<input type="date" name="event_date" value="' + esc(a?.event_date || candidate?.event_date || q.event_date || '') + '" required></label>' + select('member_number', members, 'member_number', 'Member', a?.member_number || c.candidate_member) + '<label>Source evidence / verified identity<textarea name="source_reference" required minlength="8" placeholder="Record the source ID, member alias or evidence used to verify this link"></textarea></label><label>Reason<textarea name="reason" required minlength="8"></textarea></label><button class="primary-button" ' + (c.duplicate ? 'disabled' : '') + '>Review verified assignment</button>' + (a ? '<button class="secondary-button" type="button" data-rollback-index="' + i + '">Review rollback</button>' : '') + '</form></article>';
    }).join('');
    content.innerHTML = '<div class="page-head"><div><div class="eyebrow">Private Data Mage workspace</div><h1>Data intelligence</h1><p>Review evidence, classifications and versioned calculations. Raw scores remain unchanged.</p></div></div>' +
      '<section class="panel"><h2>Unmatched source scorecards</h2><p>Exact canonical URLs and source IDs take priority. Names alone never create a member or event. A verified source assignment links the captured source to existing parents; it does not manufacture missing arrow rows. Assigned sources remain here for corrections and rollback.</p>' + (candidatesHtml || '<p>No unmatched source issues.</p>') + '</section>' +
      '<section class="panel"><h2>Competition Division</h2><p>The original division field represents Bow Type. Assign the separate competition Division only from source evidence. Each version retains original values and the previous version.</p><form id="classification-form" class="intelligence-form">' + select('event_key', events, 'event_key', 'Event') + '<label>Recorded round<input name="round_name" required></label><label>Competition Division<input name="competition_division" required></label><label>Effective from<input type="date" name="effective_from" required></label><label>Effective to (optional)<input type="date" name="effective_to"></label><label>Source reference<input name="source_reference" required minlength="8"></label><label>Reason<textarea name="reason" required minlength="8"></textarea></label><label>Previous mapping ID, for correction or reversal<input name="supersedes"></label><label><input type="checkbox" name="enabled"> Enable this verified version (leave unchecked to reverse a previous version)</label><button class="primary-button">Review classification version</button></form>' + detail('Classification versions', mapping) + detail('Missing or conflicting classifications', queue.classification_conflicts) + '</section>' +
      '<section class="panel"><h2>Source division to Bow Type mapping</h2><p>Use explicit source references for aliases. No equipment or competition category is inferred from the round alone.</p><form id="bow-mapping-form" class="intelligence-form"><label>Original source division<input name="source_division" required></label><label>Bow Type<input name="bow_type" required></label><label>Effective from<input type="date" name="effective_from" required></label><label>Effective to (optional)<input type="date" name="effective_to"></label><label>Source reference<input name="source_reference" required minlength="8"></label><label>Reason<textarea name="reason" required minlength="8"></textarea></label><label>Previous mapping ID<input name="supersedes"></label><label><input type="checkbox" name="enabled"> Enable verified mapping</label><button class="primary-button">Review Bow Type mapping</button></form>' + detail('Bow Type mapping versions', queue.bow_mappings) + '</section>' +
      '<section class="panel"><h2>Scoring and weighting versions</h2><p>No default coefficients. Missing or disabled weights produce no weighted value. Existing %GMB stays a separate source metric.</p><form id="scoring-form" class="intelligence-form">' + ['round_name', 'distance', 'competition_division', 'class_name', 'bow_type', 'arrow_count', 'target_face'].map(k => '<label>' + esc(k.replaceAll('_', ' ')) + '<input name="' + k + '" required></label>').join('') + '<label>Round maximum<input type="number" min="1" step="any" name="round_maximum" required></label><label>Approved coefficient<input type="number" min="0.000001" step="any" name="coefficient" placeholder="No default"></label><label>Effective from<input type="date" name="effective_from" required></label><label>Effective to (optional)<input type="date" name="effective_to"></label><label>Source reference<input name="source_reference" required minlength="8"></label><label>Reason<textarea name="reason" required minlength="8"></textarea></label><label>Previous config ID<input name="supersedes"></label><label><input type="checkbox" name="enabled"> Enable this approved version</label><button type="button" class="secondary-button" id="preview-weight">Preview representative effects</button><button class="primary-button">Review scoring version</button></form><div id="weight-preview" aria-live="polite"></div>' + detail('Scoring versions', scoring) + '</section>' +
      '<section class="panel"><h2>Milestone calculation audit</h2><p>All ' + number(catalogue.length) + ' rules are audited. Load expanded source evidence to complete precision and format checks. Pending definitions never become confirmed awards.</p><button type="button" id="load-full-audit" class="secondary-button">Load expanded arrows and calculate audit</button><div id="milestone-audit">' + auditTable(audit, esc, number) + '</div></section>' +
      '<section class="panel"><h2>Recalculation and reconciliation</h2><p>Dry-run first. Publication uses a complete source/calculation version and a one-use reviewed change. Imports and corrections queue new work automatically. Retries retain their error history.</p><button class="secondary-button" type="button" id="dry-run-calculation">Generate dry-run report</button><div id="calculation-report"></div>' + detail('Queued and completed jobs', queue.jobs) + '</section>' +
      '<section class="panel"><h2>Match audit history</h2>' + detail('Before, after, actor, time and rollback history', queue.history) + '</section>';
    const formObject = f => Object.fromEntries(new FormData(f));
    const configBase = f => { const row = formObject(f); row.enabled = new FormData(f).has('enabled'); row.effective_to ||= null; row.supersedes ||= null; return row; };
    const runReview = async (table, row) => { try { await review(table, row); } catch (e) { notify(e.message); } };
    content.querySelectorAll('[data-match-index]').forEach(f => {
      f.elements.event_key.addEventListener('change', () => { const e = events.find(e => e.event_key === f.elements.event_key.value); f.elements.event_date.value = e?.event_date || ''; });
      f.addEventListener('submit', async e => { e.preventDefault(); const c = candidates[Number(f.dataset.matchIndex)], r = formObject(f);
        await runReview('quiver_match_changes', { change_id: crypto.randomUUID(), operation: 'assign', issue_id: c.issue.issue_id, event_key: r.event_key, event_date: r.event_date, member_number: r.member_number, expected_version: c.assignment?.version_id || null, reason: r.reason, evidence: { source_reference: r.source_reference, original_issue: c.issue, confidence: c.confidence, conflicts_reviewed: true, source_fingerprint: c.source_fingerprint } }); });
    });
    content.querySelectorAll('[data-rollback-index]').forEach(b => b.addEventListener('click', async () => {
      const c = candidates[Number(b.dataset.rollbackIndex)], f = b.closest('form');
      if (!f.elements.reason.reportValidity() || !f.elements.source_reference.reportValidity()) return;
      await runReview('quiver_match_changes', { change_id: crypto.randomUUID(), operation: 'rollback', issue_id: c.issue.issue_id, expected_version: c.assignment.version_id, reason: f.elements.reason.value, evidence: { source_reference: f.elements.source_reference.value, rollback_of: c.assignment.version_id } });
    }));
    content.querySelector('#classification-form').addEventListener('submit', async e => { e.preventDefault(); await runReview('quiver_classification_versions', { mapping_id: crypto.randomUUID(), ...configBase(e.target) }); });
    content.querySelector('#bow-mapping-form').addEventListener('submit', async e => { e.preventDefault(); await runReview('quiver_bow_mapping_versions', { mapping_id: crypto.randomUUID(), ...configBase(e.target) }); });
    function scoringRow(form) {
      const r = configBase(form), dimensions = {}; for (const k of ['round_name', 'distance', 'competition_division', 'class_name', 'bow_type', 'arrow_count', 'target_face']) { dimensions[k] = r[k]; delete r[k]; }
      return { ...r, config_id: crypto.randomUUID(), dimensions, round_maximum: Number(r.round_maximum), coefficient: r.coefficient ? Number(r.coefficient) : null };
    }
    content.querySelector('#scoring-form').addEventListener('submit', async e => { e.preventDefault(); await runReview('quiver_scoring_versions', scoringRow(e.target)); });
    content.querySelector('#preview-weight').addEventListener('click', async () => {
      const form = content.querySelector('#scoring-form'); if (!form.reportValidity()) return;
      const config = scoringRow(form);
      try {
        // Source dimensions come from ends and audited mappings, never the proposed config.
        const [ends, cards] = await Promise.all([loadTable('quiver_ends'), loadTable('quiver_scorecards')]);
        const reconciled = root.QuiverIntelligence.reconcile(results, cards, ends);
        const effective = root.QuiverIntelligence.effectiveVersions(mapping,'mapping_id');
        const sample = root.QuiverIntelligence.classifications(results, effective).filter(r => reconciled.some(v => v.status === 'reconciled' && v.event_key === r.event_key && v.member_number === r.member_number && v.round === r.round_name)).map(r => {
          const ids = new Set(cards.filter(c => c.event_key === r.event_key && c.member_number === r.member_number).map(c => c.card_id));
          const e = ends.filter(e => ids.has(e.card_id) && e.round_name === r.round_name), distances = new Set(e.map(e => e.distance)), faces = new Set(e.map(e => e.target));
          return { ...r, arrow_count: r.verified_arrows, distance: distances.size === 1 ? e[0]?.distance : null, target_face: faces.size === 1 ? e[0]?.target : null };
        }).map(r => ({ result_id: r.result_id, metric: root.QuiverIntelligence.weighted(r, config) })).filter(r => r.metric).slice(0, 12);
        content.querySelector('#weight-preview').innerHTML = detail('Representative effects (raw scores retained)', sample.length ? sample : { message: 'No reconciled performances match all proposed dimensions and dates. Disabled configs produce no weighted metrics.' });
      } catch (e) { notify(e.message); }
    });
    content.querySelector('#load-full-audit').addEventListener('click', async e => {
      e.target.disabled = true;
      try { const [ends, cards] = await Promise.all([loadTable('quiver_ends'), loadTable('quiver_scorecards')]);
        const data = { ...state.data, members, events, results, milestone_catalogue: catalogue, milestones: stored, ends, scorecards: cards, scoring_versions:scoring, classification_versions:mapping };
        const evidence = ctx.milestoneEvidence(data);
        content.querySelector('#milestone-audit').innerHTML = auditTable(root.QuiverIntelligence.milestoneAudit(data, [...stored, ...evidence]), esc, number);
      } catch (err) { notify(err.message); } finally { e.target.disabled = false; }
    });
    content.querySelector('#dry-run-calculation').addEventListener('click', async e => {
      e.target.disabled = true;
      try { const report = await rpc('quiver_build_calculation_report', {}), target = content.querySelector('#calculation-report');
        const job = queue.jobs.find(j => j.source_version === report.source_version && j.calculation_version === report.calculation_version && j.status !== 'completed');
        target.innerHTML = detail('Read-only dry-run: reconciliation, changed means, milestones, weights and coverage', report) + (job ? '<button type="button" class="primary-button" id="publish-calculation">Review publication of this complete version</button>' : '<p>No unpublished job matches this source version. Refresh the workspace after imports or corrections.</p>');
        target.querySelector('#publish-calculation')?.addEventListener('click', () => void runReview('quiver_recalculation_changes', { change_id: crypto.randomUUID(), job_id: job.job_id, expected_source_version: report.source_version, reason: 'Reviewed dry-run source reconciliation and complete derived version' }));
      } catch (err) { notify(err.message); } finally { e.target.disabled = false; }
    });
  }
  function auditTable(rows, esc, number) {
    return '<div class="table-scroll"><table><thead><tr><th>Rule</th><th>Implementation</th><th>Inputs</th><th>Qualifying members</th><th>Coverage</th><th>Reason for zero</th></tr></thead><tbody>' + rows.map(r => '<tr><td>' + esc(r.milestone_id + ' ' + r.name) + '</td><td>' + esc(r.implementation_status) + '</td><td>' + esc(r.required_inputs) + '</td><td>' + number(r.qualifying_members) + '</td><td>' + number(r.source_coverage.result_rows) + ' results; ' + number(r.source_coverage.verified_ends) + ' verified ends; ' + number(r.source_coverage.arrows) + ' arrows</td><td>' + esc(r.zero_reason || '-') + '</td></tr>').join('') + '</tbody></table></div>';
  }
  root.QuiverWorkspace = { render };
})(globalThis);
