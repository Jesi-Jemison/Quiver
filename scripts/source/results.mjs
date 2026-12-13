// Parser for archersdiary.com/ViewResults.aspx pages.
//
// Result tables are read by header NAME, never by column position or table width:
// over the years the source has used 1–4 distance groups, an optional
// Actual/Handicap/Allowed block, and different suffix columns, and a page can hold
// any number of tables (one per round/division). Each header is classified by a
// small grammar; an unknown header means the table goes to review instead of
// being guessed.

import { clean, dataRows, headerRow, parseHtml, rowTexts } from './html.mjs';

/** The club rule: titles containing “non-league” or “non league” are non-league; all other titles default to league. */
export function shootTypeFromTitle(text) {
  return /\bnon(?:[ -]+)league\b/i.test(String(text ?? '')) ? 'non_league' : 'league';
}

export const RESULTS_PARSER_VERSION = 'quiver-results-3';

/** Round names differ only in house style between the heading and the rows (SWFA/WA/FITA prefixes, a trailing "m", a venue in brackets). */
export function roundKey(name) {
  return String(name ?? '').toLowerCase().replace(/\([^)]*\)/g, '').replace(/\b(?:swfa|wa|fita)(?![a-z])/g, '').replace(/(\d)\s*m\b/g, '$1').replace(/[^a-z0-9/]+/g, '');
}
export function sameRound(a, b) {
  const x = roundKey(a), y = roundKey(b);
  return Boolean(x) && Boolean(y) && (x === y || x.startsWith(y) || y.startsWith(x));
}

const LABELS = ['Practice', 'Competition(s)', 'Competition', 'DOS', 'Judge(s)', 'Judges', 'Temperature', 'Wind', 'Notes'];
const LABEL_KEYS = { practice: 'practice_time', 'competition(s)': 'competition_time', competition: 'competition_time', dos: 'dos',
  'judge(s)': 'judges', judges: 'judges', temperature: 'temperature', wind: 'wind', notes: 'notes' };

/**
 * Each results table sits under a heading such as
 *   "SWFA 42 - Non League, DIV 1 - Grange - 29/11/2026"
 * = event title, competition division (after the last comma), round, date — followed by
 * Practice / Competition(s) / DOS / Judge(s) / Temperature / Wind / Notes.
 * The competition division (DIV 1) is NOT the bow "Division" column (Recurve, Compound…).
 */
export function parseSessionHeading(texts) {
  const index = texts.findLastIndex(t => /\s-\s\d{1,2}\/\d{1,2}\/\d{2,4}$/.test(t.text));
  if (index < 0) return null;
  const heading = texts[index].text;
  const parts = heading.split(/\s+-\s+/);
  const date = parts.pop();
  const round = parts.length > 1 ? parts.pop() : null;
  const rest = parts.join(' - ');
  const comma = rest.lastIndexOf(',');
  const session = {
    heading, event_title: comma > 0 ? rest.slice(0, comma).trim() : rest.trim(),
    competition_division: comma > 0 ? rest.slice(comma + 1).trim() || null : null,
    round_heading: round, date_text: date
  };
  // A title with “non-league” or “non league” is Non League; other titles use the League default.
  session.source_shoot_type = shootTypeFromTitle(rest);
  const after = texts.slice(index + 1).map(t => t.text).join(' ');
  const pattern = new RegExp(`(${LABELS.map(l => l.replace(/[()]/g, '\\$&')).join('|')}):\\s*(.*?)(?=\\s*(?:${LABELS.map(l => l.replace(/[()]/g, '\\$&')).join('|')}):|$)`, 'g');
  for (const m of after.matchAll(pattern)) {
    const key = LABEL_KEYS[m[1].toLowerCase()];
    if (key && session[key] === undefined) session[key] = m[2].trim() || null;
  }
  return session;
}

const IDENTITY = {
  archer: /^(archer|name|archer name|participant)$/,
  gender: /^(gender|sex)$/,
  club: /^club$/,
  ageClass: /^(class|age class|age)$/,
  division: /^(division|bow|bow type|equipment)$/,
  round: /^round$/,
  place: /^(place|pos|position|rank|#)$/
};
const SUFFIX = {
  total: /^total$/, average: /^(average|avg)$/, rating: /^rating$/, percentGmb: /^% ?gmb$/,
  classification: /^classification$/, actual: /^actual$/, handicap: /^handicap$/, allowed: /^allowed$/, handicapChange: /^change$/,
  hits: /^hits$/, golds: /^golds$/, tens: /^10s$/, xs: /^xs?$/
};

const key = h => clean(h).toLowerCase();

/**
 * Classify headers into a layout. Returns { layout, signature } or throws
 * LayoutReview with the offending header.
 */
export class LayoutReview extends Error {
  constructor(message, header) { super(message); this.header = header; }
}

export function classifyHeaders(headers) {
  const layout = { identity: {}, stages: [], suffix: {} };
  const h = headers.map(key);
  for (let i = 0; i < h.length; i++) {
    const name = h[i];
    const identity = Object.entries(IDENTITY).find(([, p]) => p.test(name));
    if (identity) { set(layout.identity, identity[0], i, headers[i]); continue; }

    let m = name.match(/^(?:dist|distance)\s*(\d+)$/);
    if (m) {
      const stage = { index: Number(m[1]), distanceCol: i, scoreCol: null, averageCol: null, distanceHeader: null };
      if (h[i + 1] === 'score') { stage.scoreCol = i + 1; i++; }
      if (h[i + 1] === 'average' && stage.scoreCol !== null && !/^(rating|% ?gmb|classification)$/.test(h[i + 2] ?? '') ) { stage.averageCol = i + 1; i++; }
      if (stage.scoreCol === null) throw new LayoutReview('Distance column without a Score column', headers[i]);
      layout.stages.push(stage);
      continue;
    }
    m = name.match(/^(\d{2,3})\s*m$/); // a bare "70m" column holding that distance's score
    if (m) {
      layout.stages.push({ index: layout.stages.length + 1, distanceCol: null, scoreCol: i, averageCol: null, distanceHeader: `${m[1]}m` });
      continue;
    }
    const suffix = Object.entries(SUFFIX).find(([, p]) => p.test(name));
    if (suffix) {
      // "Average" after Total is the overall average; a stage average is consumed above.
      set(layout.suffix, suffix[0], i, headers[i]);
      continue;
    }
    if (name === '') { layout.blankColumns = [...(layout.blankColumns ?? []), i]; continue; }
    throw new LayoutReview(`Unknown result column "${clean(headers[i])}"`, headers[i]);
  }
  if (layout.identity.archer === undefined) throw new LayoutReview('No archer column', null);
  layout.stages.forEach((s, i) => {
    if (s.index !== i + 1) throw new LayoutReview(`Distance groups out of order (${s.index} at position ${i + 1})`, null);
  });
  if (layout.stages.length === 0 && layout.suffix.total === undefined) throw new LayoutReview('No score columns', null);
  const signature = [
    ...Object.keys(layout.identity).sort(), `stages:${layout.stages.length}`,
    layout.suffix.actual !== undefined ? 'handicap-block' : 'no-handicap', ...Object.keys(layout.suffix).sort()
  ].join('|');
  return { layout, signature };
}

function set(target, name, index, header) {
  if (target[name] !== undefined) throw new LayoutReview(`Duplicate "${clean(header)}" column`, header);
  target[name] = index;
}

function number(raw) {
  const s = clean(raw);
  if (!s || /^(n\/a|-|–|dns|dnf)$/i.test(s)) return null;
  if (!/^-?\d+(?:\.\d+)?%?$/.test(s)) return undefined; // unreadable, not missing
  return Number(s.replace('%', ''));
}

function readRow(layout, cells, links, sourceUrl) {
  const cell = i => (i === undefined || i === null ? '' : cells[i] ?? '');
  const warnings = [];
  const num = (i, label) => {
    const n = number(cell(i));
    if (n === undefined) { warnings.push(`unreadable_${label}`); return null; }
    return n;
  };
  const stages = layout.stages.map(s => ({
    index: s.index,
    distance: s.distanceHeader ?? (clean(cell(s.distanceCol)) || null),
    score: num(s.scoreCol, `stage_${s.index}_score`),
    average: s.averageCol === null ? null : num(s.averageCol, `stage_${s.index}_average`)
  }));
  const sx = layout.suffix;
  const total = num(sx.total, 'total');
  const actual = num(sx.actual, 'actual');
  const scored = stages.some(s => s.score) || Boolean(total) || Boolean(actual);
  const allBlank = stages.every(s => s.score === null) && total === null && actual === null;
  const stageSum = stages.length && stages.every(s => s.score !== null) ? stages.reduce((a, s) => a + s.score, 0) : null;
  const shot = sx.actual !== undefined ? actual : total;
  if (scored && stageSum !== null && shot !== null && stageSum !== shot) warnings.push('stage_sum_mismatch');
  const scorecardUrl = links.map(href => new URL(href, sourceUrl).href)
    .find(href => /\/ViewScoresheet\.aspx\?/i.test(href)) ?? null;
  return {
    archer: clean(cell(layout.identity.archer)),
    gender: clean(cell(layout.identity.gender)) || null,
    club: clean(cell(layout.identity.club)) || null,
    ageClass: clean(cell(layout.identity.ageClass)) || null,
    division: clean(cell(layout.identity.division)) || null,
    round: clean(cell(layout.identity.round)) || null,
    place: layout.identity.place === undefined ? null : num(layout.identity.place, 'place'),
    stages, total, actual,
    handicapChange: num(sx.handicapChange, 'handicap_change'), handicap: num(sx.handicap, 'handicap'), allowed: num(sx.allowed, 'allowed'),
    average: num(sx.average, 'average'), rating: num(sx.rating, 'rating'), percentGmb: num(sx.percentGmb, 'percent_gmb'),
    classification: clean(cell(sx.classification)) || null,
    // A row with no scores at all is an entry, not a zero score: pre-event snapshots look like this.
    state: scored ? 'scored' : allBlank ? 'entered' : 'zero_or_entered',
    scorecardUrl, warnings
  };
}

/** Does this table look like a results table at all (person + score headers)? */
function looksLikeResults(headers) {
  const text = headers.map(key).join(' ');
  return headers.some(h=>IDENTITY.archer.test(key(h))) && /(score|total|dist)/.test(text);
}

/**
 * Parse every results table on a page.
 * Returns { tables: [{ tableIndex, signature, headers, rows }], reviews: [...], title }.
 */
export function parseResultsPage(html, { sourceUrl = 'https://archersdiary.com/ViewResults.aspx' } = {}) {
  const page = parseHtml(html);
  const tables = [];
  const reviews = [];
  let previousEnd = -1;
  for (const table of page.tables) {
    const header = headerRow(table) ?? table.rows[0];
    if (!header) continue;
    const headers = rowTexts(header);
    if (!looksLikeResults(headers)) continue;
    const body = (headerRow(table) ? dataRows(table) : table.rows.slice(1))
      .filter(r => r.cells.length > 1);
    let classified;
    try {
      classified = classifyHeaders(headers);
    } catch (error) {
      if (!(error instanceof LayoutReview)) throw error;
      reviews.push({ code: 'unknown_result_layout', tableIndex: table.index, detail: error.message, headers, rows: body.length });
      continue;
    }
    const rows = [];
    body.forEach((row, i) => {
      let cells = rowTexts(row);
      if (cells.length !== headers.length) {
        // A distance that wasn't shot is drawn as one cell spanning its Dist/Score/Average columns.
        const spanned = row.cells.flatMap(c => [clean(c.text), ...Array(Math.max(0, (Number(c.attrs?.colspan) || 1) - 1)).fill('')]);
        if (spanned.length === headers.length) cells = spanned;
      }
      if (cells.length !== headers.length) {
        reviews.push({ code: 'result_row_width', tableIndex: table.index, rowIndex: i, 
          // Shape only (words become "w"), so a skipped row can be diagnosed without printing a name.
          detail: `${cells.length} cells for ${headers.length} headers [${headers.join(' | ')}] row shape [${cells.map(c => c.replace(/[A-Za-z][A-Za-z'’.-]*/g, 'w').slice(0, 24)).join(' | ')}]` });
        return;
      }
      const parsed = readRow(classified.layout, cells, row.cells.flatMap(c => c.links.map(l => l.href)), sourceUrl);
      // Archer's Diary shows scores in red when the scoresheet has an error or is invalid.
      parsed.flaggedInvalid = row.cells.some(c => /\bred\b|#f00\b|#ff0000|invalid|error/i.test(`${c.attrs.class ?? ''} ${c.attrs.style ?? ''} ${c.attrs.color ?? ''}`)) ||
        /\bred\b|invalid|error/i.test(`${row.attrs.class ?? ''} ${row.attrs.style ?? ''}`);
      if (!parsed.archer) return; // spacer / subtotal rows
      rows.push({ rowIndex: i, cells, ...parsed });
    });
    const session = parseSessionHeading(page.texts.filter(t => t.position > previousEnd && t.position < table.position));
    previousEnd = table.endPosition ?? table.position;
    if (!session) reviews.push({ code: 'session_heading_missing', tableIndex: table.index, detail: 'no "Event, DIV - Round - date" heading above this table' });
    else {
      const rounds = [...new Set(rows.map(r => r.round).filter(Boolean))];
      if (session.round_heading && rounds.length && !rounds.some(r => sameRound(r, session.round_heading))) {
        reviews.push({ code: 'session_round_mismatch', tableIndex: table.index, detail: `heading says ${session.round_heading}, rows say ${rounds.join(', ')}` });
      }
    }
    for (const row of rows) row.session = session;
    tables.push({ tableIndex: table.index, signature: classified.signature, headers, session, rows });
  }
  return { parserVersion: RESULTS_PARSER_VERSION, title: page.title, tables, reviews };
}
