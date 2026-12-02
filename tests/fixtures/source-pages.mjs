import { Session } from '../../scripts/source/fetch.mjs';
// Synthetic pages shaped like Archer's Diary output. All names are fictional.

export const LEAGUE_ID = 'a1111111-2222-4333-8444-555555555555'; // register (EventEnrol) id
export const LEAGUE_RESULTS_ID = '0' + LEAGUE_ID; // results id: same GUID with a leading 0
export const RESULTS_ID = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';

const selects = club => `
<select name="ctl00$mainContent$ddlCountry" id="ctl00_mainContent_ddlCountry" onchange="javascript:setTimeout('__doPostBack(\\'ctl00$mainContent$ddlCountry\\',\\'\\')', 0)">
  <option selected="selected" value="1">Australia</option></select>
<select name="ctl00$mainContent$ddlState" id="ctl00_mainContent_ddlState">
  <option value="2">Archery ACT</option><option ${club !== 'Canberra Archery Club' ? 'selected="selected"' : ''} value="3">Archery NSW</option></select>
<select name="ctl00$mainContent$ddlClub" id="ctl00_mainContent_ddlClub">
  ${club !== 'Canberra Archery Club'
    ? `<option ${club === 'Shirewood Forest Archers' ? '' : 'selected="selected"'} value="40">Hilltop Archers</option><option ${club === 'Shirewood Forest Archers' ? 'selected="selected"' : ''} value="41">Shirewood Forest Archers</option>`
    : '<option selected="selected" value="10">Canberra Archery Club</option><option value="11">Tuggeranong Archery Club</option>'}
</select>`;

function eventRow({ id, title, date, closes = '', count, entrants, textLabels = false }) {
  const register = entrants.length
    ? `<table class="reg">${entrants.map(([oz, name]) => `<tr><td>${textLabels ? oz : `<img src="oz.png" alt="OzBow ${oz}">`}</td><td>${name}</td></tr>`).join('')}</table>`
    : '<table class="reg"><tr><td colspan="2">No registered archers...</td></tr></table>';
  return `<tr><td><a href="EventEnrol.aspx?id=${id}">${title}</a></td><td>${date}</td><td>${closes}</td><td>Club event</td>
    <td>${count}${register}</td></tr>`;
}

export function upcomingPage(events, club = 'Shirewood Forest Archers') {
  return `<!DOCTYPE html><html><head><title>Upcoming Events</title></head><body>
<form method="post" action="./UpcomingEvents.aspx" id="aspnetForm">
<input type="hidden" name="__VIEWSTATE" id="__VIEWSTATE" value="vs-${club.length}" />
<input type="hidden" name="__EVENTVALIDATION" value="ev" />
${selects(club)}
<table id="ctl00_mainContent_gvEvents"><tr><th>Event</th><th>Date</th><th>Closes</th><th>Notes</th><th>Registered Archers</th></tr>
${events.map(eventRow).join('\n')}
</table>
<div style="display:none"><table id="details"><tr><th>Flight</th><th>Practice</th><th>Start</th></tr></table></div>
</form></body></html>`;
}

export const SUNDAY_ENTRANTS = [
  ['30', 'Fletcher, Robin'], ['20', 'Arrowsmith, Kit'], ['15', 'Bowyer, Sam'], ['40', 'Quill, Jordan']
];

export const sundayUpcoming = (entrants = SUNDAY_ENTRANTS) => upcomingPage([
  { id: LEAGUE_ID, title: 'SWFA League 42', date: '29/11/2026', closes: '29/11/2026',
    count: `${entrants.length} (${30 - entrants.length} places left)`, entrants },
  { id: '99999999-2222-4333-8444-555555555555', title: 'Working Bee and AGM', date: '06/12/2026', count: '0', entrants: [] },
  { id: '88888888-2222-4333-8444-555555555555', title: 'SWFA League 43', date: '13/12/2026', count: '0', entrants: [] }
]);

const HEAD_2026 = ['Archer', 'Gender', 'Club', 'Class', 'Division', 'Round', 'Dist 1', 'Score', 'Average', 'Dist 2', 'Score', 'Average',
  'Total', 'Average', 'Rating', '% GMB', 'Classification'];

function resultsTable(headers, rows, scorecards = false) {
  return `<table class="results"><tr>${headers.map(h => `<th>${h}</th>`).join('')}</tr>
${rows.map((r, i) => `<tr>${r.map((c, j) => `<td>${j === 0 && scorecards ? `<a href="ViewScoresheet.aspx?eid=${RESULTS_ID}&amp;fid=1&amp;aid=${i + 1}">${c}</a>` : c}</td>`).join('')}</tr>`).join('\n')}
</table>`;
}

/** The heading and session block Archer's Diary prints above each results table. */
export const sessionHeading = (division, round, date = '29/11/2026', event = 'SWFA 42 - Non League') =>
  `<h3>${event}${division ? `, ${division}` : ''} - ${round} - ${date}</h3>
<div class="row"><div><b>Practice:</b> 9:00 AM</div><div><b>Competition(s):</b> 9:30 AM</div><div><b>DOS:</b> </div><div><b>Judge(s):</b> </div>
<div><b>Temperature:</b> 24°C</div><div><b>Wind:</b> Light</div><div><b>Notes:</b> </div></div>`;

const notes = '<div class="notes"><b>NOTES:</b><ul><li>Click on an archer\'s name to see that scoresheet</li><li>Scores shown in <span style="color:red">red</span> indicate the archer\'s scoresheet has an error or is invalid.</li></ul></div>';

export function resultsPage(tables, title = 'SWFA League 42') {
  return `<html><head><title>${title}</title></head><body><h2>${title}</h2>${tables.join('\n')}</body></html>`;
}

/** Day-of snapshot: rows exist, no scores. */
export const preEventResults = () => resultsPage([sessionHeading('DIV 1', 'WA 60/900'), resultsTable(HEAD_2026, [
  ['Robin Fletcher', 'F', 'Shirewood Forest Archers', 'Open', 'Recurve', 'WA 60/900', '50m', '', '', '40m', '', '', '0', '', '', '', ''],
  ['Kit Arrowsmith', 'M', 'Shirewood Forest Archers', 'Open', 'Compound', 'WA 60/900', '50m', '', '', '40m', '', '', '', '', '', '', '']
])]);

export const finalResults = ({ robinTotal = 512 } = {}) => resultsPage([
  sessionHeading('DIV 1', 'WA 60/900'),
  resultsTable(HEAD_2026, [
    ['Robin Fletcher', 'F', 'Shirewood Forest Archers', 'Open', 'Recurve', 'WA 60/900', '50m', String(robinTotal - 270), '7.83', '40m', '270', '9.00', String(robinTotal), '8.53', '61', '72.1', 'A3'],
    ['Kit Arrowsmith', 'M', 'Shirewood Forest Archers', 'Open', 'Compound', 'WA 60/900', '50m', '300', '10.00', '40m', '290', '9.67', '590', '9.83', '88', '95.0', 'MB']
  ], true),
  notes,
  sessionHeading('DIV 2', 'Junior 30m'),
  resultsTable(HEAD_2026, [
    ['Sam Bowyer', 'M', 'Shirewood Forest Archers', 'U16', 'Barebow', 'Junior 30m', '30m', '250', '8.33', '20m', '260', '8.67', '510', '8.50', '55', '70.0', 'B2'],
    ['Alex Newbie', 'F', 'Shirewood Forest Archers', 'Open', 'Longbow', 'Junior 30m', '30m', '150', '5.00', '20m', '170', '5.67', '320', '5.33', '20', '40.0', 'n/a']
  ])
]);

/** 2022–2024 style: one distance plus a handicap block. */
export const handicapResults = () => resultsPage([resultsTable(
  ['Archer', 'Gender', 'Club', 'Class', 'Division', 'Round', 'Dist 1', 'Score', 'Average', 'Actual', 'Handicap', 'Allowed', 'Total', 'Average', 'Rating', '% GMB', 'Classification'],
  [['Robin Fletcher', 'F', 'Shirewood Forest Archers', 'Open', 'Recurve', 'Short Canberra', '30m', '600', '8.33', '600', '40', '120', '720', '8.33', '50', '60', 'B1']]
)], 'League 12 2023');

export const unknownLayoutResults = () => resultsPage([resultsTable(
  ['Archer', 'Division', 'Round', 'Dist 1', 'Score', 'Bonus', 'Total'],
  [['Robin Fletcher', 'Recurve', 'Novelty', '20m', '200', '5', '205']]
)], 'Novelty shoot');

/**
 * EventResults.aspx: Country → RGB → Organiser → Year filters, then "Date | Event Name".
 * Defaults match the real page (Archery Australia / AA High Performance / current year).
 * `byYear` maps a year to its Shirewood events: [{ id, date: 'dd/mm/yyyy', title }].
 */
export function eventResultsList({ rgb = 'Archery Australia', organiser = 'AA High Performance', year = '2026', byYear = {} } = {}) {
  const opt = (value, text, sel) => `<option ${sel ? 'selected="selected" ' : ''}value="${value}">${text}</option>`;
  const rgbs = ['Archery Australia', 'Archery ACT', 'Archery NSW', 'Archery Victoria'];
  const orgs = rgb === 'Archery NSW' ? ['Archery NSW', 'Hilltop Archers', 'Shirewood Forest Archers'] : ['AA High Performance', 'Archery Australia'];
  const org = orgs.includes(organiser) ? organiser : orgs[0];
  const events = org === 'Shirewood Forest Archers' ? byYear[year] ?? [] : [{ id: 'cb1e9d69-fdd6-4e72-9e40-d82d24cb5e36', date: '02/09/2026', title: 'HP Camp - Main' }];
  return `<!DOCTYPE html><html><head><title>Event Results</title></head><body>
<form method="post" action="./EventResults.aspx" id="aspnetForm">
<input type="hidden" name="__VIEWSTATE" id="__VIEWSTATE" value="vs-${rgb.length}-${org.length}-${year}" />
<input type="hidden" name="__EVENTVALIDATION" value="ev" />
<select name="ctl00$mainContent$ddlCountry" id="ctl00_mainContent_ddlCountry">${opt(1, 'Australia', true)}</select>
<select name="ctl00$mainContent$ddlRGB" id="ctl00_mainContent_ddlRGB">${rgbs.map((r, i) => opt(10 + i, r, r === rgb)).join('')}</select>
<select name="ctl00$mainContent$ddlOrganiser" id="ctl00_mainContent_ddlOrganiser">${orgs.map((o, i) => opt(100 + i, o, o === org)).join('')}</select>
<select name="ctl00$mainContent$ddlYear" id="ctl00_mainContent_ddlYear">${['2022', '2023', '2024', '2025', '2026', '2027'].map(y => opt(y, y, y === year)).join('')}</select>
<input type="checkbox" name="ctl00$mainContent$chkFuture" id="ctl00_mainContent_chkFuture" /><label for="ctl00_mainContent_chkFuture">Show future events?</label>
<table id="ctl00_mainContent_gvResults"><tr><th>Date</th><th>Event Name</th></tr>
${events.map(e => `<tr><td>${e.date}</td><td><a href="https://archersdiary.com/ViewResults.aspx?id=0${e.id}">${e.title}</a></td></tr>`).join('\n')}
</table></form>
<p>Please enable JavaScript and cookies. Disclaimer · Privacy · Cookies.</p></body></html>`;
}

/** The register as the real page shows it (screenshot 3 Dec 2026): flight + competition division text, no counts. Fictional names. */
export const realShapeUpcoming = () => upcomingPage([
  { id: 'f6666666-2222-4333-8444-555555555555', title: 'SWFA 43 - Non League', date: '06/12/2026', count: '', textLabels: true, entrants: [
    ['Flight: 1 - DIV 1 - Shire - Shire', 'Fletcher, Robin'], ['Flight: 1 - DIV 1 - Shire - Shire', 'Arrowsmith, Kit'],
    ['Flight: 3 - DIV 3 - Junior Shire - Junior Shire', 'Bowyer, Sam'], ['Flight: 3 - DIV 3 - Junior Shire - Junior Shire', 'Quill, Jordan']] },
  { id: 'a7777777-2222-4333-8444-555555555555', title: 'SWFA 2026 Xmas Fun Shoot', date: '20/12/2026', count: '', entrants: [] }
]);

export const scoresheet = (ends, footer = '') => `<table><tr><td>Robin Fletcher</td></tr><tr><td>SWFA 42 - Non League</td><td>29/11/2026</td></tr><tr><td>WA 60/900</td><td>Open Female Recurve</td></tr></table>
<table id="ctl04_tblScoresheet"><tr><td>Distance: 18m</td><td>WA 40cm (3 spot)</td><td>Avg</td><td>Notes</td></tr>${
  ends.map(([arrows, total, cumulative], i) => `<tr><td>${(i + 1) * 3}</td>${arrows.map(a => `<td>${a}</td>`).join('')}<td>${total}</td><td>${cumulative}</td><td>${(total / 3).toFixed(2)}</td></tr>`).join('')}${footer}</table>`;

// A fake archersdiary.com: the list page follows the posted filter values, like the real form.
export function fakeDiary(byYear, { upcoming = () => sundayUpcoming(), olderPage = () => resultsPage([sessionHeading('DIV 1', 'WA 60/900', '22/11/2026', 'SWFA League 41')]) } = {}) {
  const requests = [];
  const fetchImpl = async (url, init) => {
    const u = new URL(url);
    const form = init.body ? Object.fromEntries(new URLSearchParams(init.body)) : null;
    requests.push({ path: u.pathname, target: form?.__EVENTTARGET ?? null, id: u.searchParams.get('id') });
    let body;
    if (/UpcomingEvents/i.test(u.pathname)) body = upcoming();
    else if (/EventResults/i.test(u.pathname)) {
      const pick = (name, values) => values[form?.[`ctl00$mainContent$${name}`]];
      body = eventResultsList({
        rgb: pick('ddlRGB', { 10: 'Archery Australia', 11: 'Archery ACT', 12: 'Archery NSW', 13: 'Archery Victoria' }) ?? 'Archery Australia',
        organiser: pick('ddlOrganiser', { 100: form?.['ctl00$mainContent$ddlRGB'] === '12' ? 'Archery NSW' : 'AA High Performance', 101: 'Hilltop Archers', 102: 'Shirewood Forest Archers' }) ?? 'AA High Performance',
        year: form?.['ctl00$mainContent$ddlYear'] ?? '2026', byYear
      });
    } else if (/ViewResults/i.test(u.pathname)) body = u.searchParams.get('id') === LEAGUE_RESULTS_ID ? finalResults() : olderPage(u.searchParams.get('id'));
    else if (/ViewScoresheet/i.test(u.pathname)) body = scoresheet([[['X', '9', 'M'], 19, 19]]) + ' '.repeat(500);
    return new Response(body.padEnd(600), { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } });
  };
  return { session: new Session({ fetchImpl, delayMs: 0 }), requests };
}

export const SHIREWOOD_2026 = [
  { id: 'c3333333-2222-4333-8444-555555555555', date: '13/12/2026', title: 'SWFA League 43' },
  { id: LEAGUE_ID, date: '29/11/2026', title: 'SWFA 42 - Non League' },
  { id: 'b2222222-2222-4333-8444-555555555555', date: '22/11/2026', title: 'SWFA League 41' },
  { id: 'd4444444-2222-4333-8444-555555555555', date: '15/11/2026', title: 'SWFA League 40' }
];
