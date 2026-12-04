// Parser for archersdiary.com/UpcomingEvents.aspx (after the club filter is applied).
// Each event has a register link (EventEnrol.aspx?id=<guid>), a date, an optional
// closing date, notes, and a "Registered Archers" list of [what they entered, "Surname, Given"]. The first column is a flight and
// competition division ("Flight: 1 - DIV 1 - Shire - Shire") or an OzBow/round code.
// There's no gender or bow type until results are published.

import { clean, dataRows, headerRow, parseHtml, rowTexts } from './html.mjs';
import { parseDate } from './dates.mjs';
import { eventGuid } from './hash.mjs';

export const UPCOMING_PARSER_VERSION = 'quiver-upcoming-2';

const ENROL = /EventEnrol\.aspx\?(?:[^"'#]*&)?id=(0?[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i;
const OZBOW = /^(?:oz\s*bow\s*)?(\d{1,3})(?:\s*m)?$/i;
const NO_ENTRANTS = /^no registered archers/i;

export class UpcomingReview extends Error {}

function enrolId(href) {
  return eventGuid(href.match(ENROL)?.[1]);
}

/**
 * The first column of a register row. Seen on the real page:
 *   "Flight: 1 - DIV 1 - Shire - Shire"   (flight, competition division, then the round/class text)
 *   "OzBow 25", "AA 40/720", "WA 70/720"   (what they entered)
 * The text is kept whole; flight and division are read out of it when present.
 */
export function parseEntryLabel(text) {
  const label = clean(text);
  if (!label) return null;
  const oz = label.match(OZBOW);
  return {
    entry_detail: label,
    ozbow: oz ? Number(oz[1]) : null,
    flight: Number(label.match(/\bflight:?\s*(\d+)/i)?.[1]) || null,
    competition_division: label.match(/\bDIV\s*(\d+)\b/i)?.[0].toUpperCase().replace(/\s+/, ' ') ?? null
  };
}

function registerRows(table) {
  const rows = dataRows(table);
  if (!rows.length) return null;
  if (rows.length === 1 && rows[0].cells.length <= 2 && NO_ENTRANTS.test(rowTexts(rows[0]).join(' ').trim())) return [];
  const entrants = [];
  for (const row of rows) {
    const texts = rowTexts(row);
    if (texts.length !== 2) return null;
    const entry = parseEntryLabel(texts[0]);
    // A register row is "<what they entered> | Surname, Given"; anything else isn't a register.
    if (!entry || !texts[1] || !/,/.test(texts[1])) return null;
    entrants.push({ ...entry, name: texts[1] });
  }
  return entrants;
}

function countFromText(text) {
  const t = clean(text);
  const places = t.match(/(\d+)\s*\(\s*(\d+)\s*places?\s*left\s*\)/i);
  if (places) return { registered: Number(places[1]), placesLeft: Number(places[2]) };
  const lone = t.match(/^(\d+)\b/);
  return lone ? { registered: Number(lone[1]), placesLeft: null } : { registered: null, placesLeft: null };
}

function columnIndex(headers, pattern) {
  return headers.findIndex(h => pattern.test(h));
}

/**
 * Returns { events: [...], issues: [...] }. Every event carries its own
 * register; issues explain anything that could not be read with certainty.
 */
export function parseUpcomingEvents(html, { sourceUrl = 'https://archersdiary.com/UpcomingEvents.aspx' } = {}) {
  const page = parseHtml(html);
  const issues = [];
  const events = new Map();

  // 1. Event rows: any table row holding a register link.
  for (const table of page.tables) {
    const header = headerRow(table);
    const headers = header ? rowTexts(header).map(h => h.toLowerCase()) : [];
    const col = {
      date: columnIndex(headers, /^date$/), closes: columnIndex(headers, /^closes?/),
      notes: columnIndex(headers, /^notes?$/), registered: columnIndex(headers, /registered/)
    };
    for (const row of dataRows(table)) {
      const enrol = row.cells.flatMap(c => c.links).find(l => enrolId(l.href));
      if (!enrol) continue;
      const id = enrolId(enrol.href);
      if (events.has(id)) continue;
      const texts = rowTexts(row);
      const dates = texts.map(parseDate);
      const date = col.date >= 0 ? parseDate(texts[col.date]) : dates.find(Boolean) ?? null;
      const closes = col.closes >= 0 ? parseDate(texts[col.closes]) : dates.filter(Boolean)[1] ?? null;
      const registeredCell = col.registered >= 0 ? row.cells[col.registered] : row.cells.at(-1);
      events.set(id, {
        source: 'archersdiary', sourceEventId: id, enrolUrl: new URL(enrol.href, sourceUrl).href,
        title: enrol.text || texts[0], date, closes,
        notes: col.notes >= 0 ? texts[col.notes] || null : null,
        ...countFromText(registeredCell?.text ?? ''),
        entrants: null, linkPosition: enrol.position, nestedTables: registeredCell?.tables ?? []
      });
      if (!date) issues.push({ code: 'upcoming_date_unreadable', sourceEventId: id, detail: texts.join(' | ') });
    }
  }

  // 1b. The live page is a list, not a table: each event is a block of text ("Event Info", the
  // register link, title, date, optional closing date, notes) followed by its register table.
  const enrolLinks = page.links.filter(l => enrolId(l.href) && !events.has(enrolId(l.href))).sort((a, b) => a.position - b.position);
  const tablePositions = page.tables.map(t => t.position);
  for (const [i, link] of enrolLinks.entries()) {
    const id = enrolId(link.href);
    if (events.has(id)) continue;
    const end = Math.min(enrolLinks[i + 1]?.position ?? Infinity, tablePositions.find(p => p > link.position) ?? Infinity);
    const block = page.texts.filter(t => t.position > link.position && t.position < end && t.text && !/^event info$/i.test(t.text)).map(t => t.text);
    const rest = block[0] === link.text ? block.slice(1) : block;
    const dates = rest.map(parseDate);
    const firstDate = dates.findIndex(Boolean);
    const date = firstDate >= 0 ? dates[firstDate] : null;
    const closes = dates.filter(Boolean)[1] ?? null;
    const notes = rest.filter((t, k) => !dates[k]).join(' ').trim() || null;
    events.set(id, {
      source: 'archersdiary', sourceEventId: id, enrolUrl: new URL(link.href, sourceUrl).href, title: link.text, date, closes, notes,
      registered: null, placesLeft: null, entrants: null, linkPosition: link.position, nestedTables: []
    });
    if (!date) issues.push({ code: 'upcoming_date_unreadable', sourceEventId: id, detail: rest.join(' | ') });
  }

  // 2. Register tables: nested in the event's cell, or the next ones after its link.
  const ordered = [...events.values()].sort((a, b) => a.linkPosition - b.linkPosition);
  for (const table of page.tables) {
    const entrants = registerRows(table);
    if (entrants === null) continue;
    const owner = ordered.find(e => e.nestedTables.includes(table.index)) ??
      ordered.filter(e => e.linkPosition < table.position).at(-1);
    if (!owner) { issues.push({ code: 'register_without_event', detail: `table ${table.index}` }); continue; }
    if (owner.entrants && owner.entrants.length) {
      issues.push({ code: 'register_ambiguous', sourceEventId: owner.sourceEventId, detail: `extra table ${table.index}` });
      continue;
    }
    owner.entrants = entrants;
  }

  for (const event of ordered) {
    delete event.linkPosition;
    delete event.nestedTables;
    if (event.entrants === null) {
      event.entrants = [];
      if (event.registered) issues.push({ code: 'register_missing', sourceEventId: event.sourceEventId,
        detail: `page says ${event.registered} registered, no list found` });
    }
    if (event.registered !== null && event.registered !== event.entrants.length) {
      issues.push({ code: 'register_count_mismatch', sourceEventId: event.sourceEventId,
        detail: `page says ${event.registered}, list has ${event.entrants.length}` });
    }
    const seen = new Set();
    for (const entrant of event.entrants) {
      const k = entrant.name.toLowerCase();
      if (seen.has(k)) issues.push({ code: 'register_duplicate_name', sourceEventId: event.sourceEventId, detail: entrant.name });
      seen.add(k);
    }
  }

  const club = page.selects.find(s => /club/i.test(s.id + s.name));
  const selectedClub = club?.options.find(o => o.value === club.value)?.text ?? null;
  return { parserVersion: UPCOMING_PARSER_VERSION, selectedClub, events: ordered, issues };
}

/** Names-free description of the page layout, for diagnosing a page the parser can't read. */
export function describeUpcomingStructure(html) {
  const page = parseHtml(html);
  const shape = u => u.replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, '<guid>');
  const rows = t => dataRows(t);
  return {
    links: [...new Set(page.links.map(l => shape(l.href)))].slice(0, 30),
    tables: page.tables.map(t => {
      const r = rows(t), first = r[0] ? rowTexts(r[0]) : [];
      const register = r.length && r.every(x => x.cells.length === 2);
      return { index: t.index, id: t.id, parent: t.parent, rows: r.length, cells_per_row: [...new Set(r.map(x => x.cells.length))],
        header: headerRow(t) ? rowTexts(headerRow(t)).slice(0, 8) : null,
        // Register-shaped tables hold archer names: shape only. Others hold public event text.
        sample: register ? null : first.slice(0, 8).map(s => s.slice(0, 80)),
        link_hrefs: [...new Set(r.flatMap(x => x.cells.flatMap(c => c.links.map(l => shape(l.href)))))].slice(0, 4) };
    }).slice(0, 40),
    headings: page.texts.filter(x => x.tag).slice(0, 15).map(x => x.text.slice(0, 80)),
    // Document order of the event area: text outside tables, enrol links and table positions.
    sequence: [
      ...page.texts.filter(x => x.text).map(x => ({ at: x.position, text: x.text.slice(0, 90), tag: x.tag })),
      ...page.links.filter(l => ENROL.test(l.href)).map(l => ({ at: l.position, link: shape(l.href), text: l.text.slice(0, 90) })),
      ...page.tables.map(t => ({ at: t.position, table: t.id || t.index }))
    ].sort((a, b) => a.at - b.at).filter(x => x.table || x.link || x.at > (page.tables[0]?.position ?? 0) - 40).slice(0, 80)
  };
}
