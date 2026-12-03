// Read-only access to the public Quiver tables, using the public anon key the
// website already uses. The source updater never writes through this module.

const PAGE = 1000;

async function getAll(url, key, table, query) {
  const rows = [];
  for (let from = 0; ; from += PAGE) {
    const response = await fetch(`${url.replace(/\/$/, '')}/rest/v1/${table}?${query}`, {
      headers: { apikey: key, Authorization: `Bearer ${key}`, Range: `${from}-${from + PAGE - 1}`, 'Range-Unit': 'items' }
    });
    if (!response.ok) throw new Error(`Reading ${table} failed: HTTP ${response.status}`);
    const page = await response.json();
    rows.push(...page);
    if (page.length < PAGE) return rows;
  }
}

/** Loads the records the planner compares against. */
export async function loadQuiver({ url = process.env.SUPABASE_URL, key = process.env.SUPABASE_ANON_KEY } = {}) {
  if (!url || !key) throw new Error('Set SUPABASE_URL and SUPABASE_ANON_KEY (the public anon key), or pass --quiver FILE.');
  const [events, members, results, scorecards] = await Promise.all([
    getAll(url, key, 'quiver_events', 'select=event_key,event_date,event_name,event_id,results_url,registered_count,attended_count,no_show_count&order=event_date'),
    getAll(url, key, 'quiver_members', 'select=member_number,name,original_name&order=member_number'),
    getAll(url, key, 'quiver_results', 'select=result_id,member_number,member_name,event_key,event_date,status,score,division,class_name,gender,round_name,scorecard_url,average,rating,gmb_percent,classification&order=result_id'),
    getAll(url, key, 'quiver_scorecards', 'select=card_id,event_key,member_number,scorecard_url,scorecard_urls&order=card_id')
  ]);
  // Data Mage shoot-type settings; the table is new, so a missing table just means "none yet".
  const eventSource = await getAll(url, key, 'quiver_event_source_details', 'select=event_key,shoot_type,source_shoot_type&order=event_key').catch(() => []);
  return { loadedAt: new Date().toISOString(), events, members, results, scorecards,
    eventSource: Object.fromEntries(eventSource.map(r => [r.event_key, r])) };
}
