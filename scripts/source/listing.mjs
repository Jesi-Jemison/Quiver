// EventResults.aspx: the list of events with published results for one organiser and year.
// Filters are Country → RGB (state body) → Organiser (club) → Year, all ASP.NET postbacks.
// Rows are "Date | Event Name", the name linking to ViewResults.aspx?id=0<GUID>.

import { parseDate } from './dates.mjs';
import { eventGuid } from './hash.mjs';
import { parseHtml } from './html.mjs';

export const LIST_PARSER_VERSION = 'quiver-results-list-1';
const RESULTS_LINK = /ViewResults\.aspx\?(?:[^"'#]*&)?id=(0?[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i;
const DATE = /\b(\d{1,2}\/\d{1,2}\/\d{4})\b/;

const selected = s => s?.options.find(o => o.value === s.value)?.text ?? null;

export function parseEventResultsList(html, { host = 'https://archersdiary.com' } = {}) {
  const page = parseHtml(html);
  const organiser = page.selects.find(s => /organi[sz]er|ddlClub/i.test(`${s.id} ${s.name}`));
  const year = page.selects.find(s => /year/i.test(`${s.id} ${s.name}`)) ??
    page.selects.find(s => s.options.length && s.options.every(o => /^\d{4}$/.test(o.text)));
  const events = [];
  const seen = new Set();
  const issues = [];
  for (const table of page.tables) {
    for (const row of table.rows) {
      const link = row.cells.flatMap(c => c.links).find(l => RESULTS_LINK.test(l.href));
      if (!link) continue;
      const rawId = link.href.match(RESULTS_LINK)[1];
      const guid = eventGuid(rawId);
      if (!guid || seen.has(guid)) continue;
      seen.add(guid);
      const dateText = row.cells.map(c => c.text.match(DATE)?.[1]).find(Boolean) ?? null;
      const date = dateText ? parseDate(dateText) : null;
      if (!date) issues.push({ code: 'results_list_date_missing', detail: `${link.text}: no date in its row` });
      events.push({ sourceEventId: guid, resultsId: `0${guid}`, title: link.text, date,
        url: `${host}/ViewResults.aspx?id=0${guid}` });
    }
  }
  events.sort((a, b) => String(b.date ?? '').localeCompare(String(a.date ?? '')) || a.title.localeCompare(b.title));
  return { parserVersion: LIST_PARSER_VERSION, selectedOrganiser: selected(organiser), selectedYear: selected(year), events, issues };
}

/**
 * Which listed events to check: the `count` newest that have happened (dated on or before today).
 * The first is the one to import in full; the others are re-checked for late corrections.
 */
export function chooseLatest(events, { today, count = 3 } = {}) {
  return events.filter(e => e.date && (!today || e.date <= today)).slice(0, count);
}
