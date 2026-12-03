// Small, dependency-free HTML reader for Archer's Diary pages.
// It extracts what the parsers need — tables (nested-aware), links, hidden form
// fields and <select> controls — in document order. It is deliberately tolerant
// of unclosed <td>/<tr> tags, which ASP.NET WebForms output often has.

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

export function decodeEntities(text) {
  return String(text).replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, code) => {
    if (code[0] === '#') {
      const n = code[1].toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : match;
    }
    return ENTITIES[code.toLowerCase()] ?? match;
  });
}

export const clean = value => String(value ?? '').normalize('NFKC').replace(/\s+/gu, ' ').trim();

function attributes(source) {
  const out = {};
  const pattern = /([^\s=/>]+)(?:\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
  let m;
  while ((m = pattern.exec(source))) {
    out[m[1].toLowerCase()] = decodeEntities(m[3] ?? m[4] ?? m[5] ?? '');
  }
  return out;
}

function tokens(html) {
  const body = String(html)
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '');
  const out = [];
  const pattern = /<(\/?)([a-zA-Z][\w:-]*)([^>]*)>/g;
  let last = 0;
  let m;
  while ((m = pattern.exec(body))) {
    if (m.index > last) out.push({ type: 'text', text: decodeEntities(body.slice(last, m.index)) });
    out.push({ type: m[1] ? 'close' : 'open', tag: m[2].toLowerCase(), attrs: m[1] ? {} : attributes(m[3]) });
    last = pattern.lastIndex;
  }
  if (last < body.length) out.push({ type: 'text', text: decodeEntities(body.slice(last)) });
  return out;
}

/**
 * Parse a page into:
 *  - tables: [{ index, id, attrs, parent, position, rows: [{ attrs, cells: [{ kind, text, links, attrs, tables }] }] }]
 *  - links:  [{ href, text, position, table }]
 *  - hidden: { name: value }
 *  - selects: [{ id, name, options: [{ value, text, selected }], value }]
 *  - texts:  [{ text, position, tag }] text outside any table (headings, labels, notes)
 * `position` is a document-order counter shared by tables and links. A cell's
 * text excludes the text of tables nested inside it; those are listed in `tables`.
 */
export function parseHtml(html) {
  const tables = [];
  const links = [];
  const hidden = {};
  const selects = [];
  const texts = []; // text outside tables, in document order: { text, position, tag }
  const stack = []; // open tables
  let position = 0;
  let link = null;
  let select = null;
  let option = null;
  let title = '';
  let inTitle = false;
  const open = []; // open non-table block tags, for heading detection

  const cell = () => stack.at(-1)?.cell ?? null;
  const closeCell = table => {
    if (!table.cell) return;
    table.cell.text = clean(table.cell.parts.join(''));
    delete table.cell.parts;
    table.row ??= { attrs: {}, cells: [] };
    table.row.cells.push(table.cell);
    table.cell = null;
  };
  const closeRow = table => {
    closeCell(table);
    if (table.row?.cells.length) table.node.rows.push(table.row);
    table.row = null;
  };
  const appendText = text => {
    const c = cell();
    if (c) c.parts.push(text);
    if (link) link.parts.push(text);
    if (option) option.parts.push(text);
    if (inTitle) title += text;
    if (!stack.length && !inTitle && !option && clean(text)) {
      texts.push({ text: clean(text), position: position++, tag: open.findLast(t => /^h[1-6]$|^b$|^strong$|^label$/.test(t)) ?? null });
    }
  };

  for (const token of tokens(html)) {
    if (token.type === 'text') { appendText(token.text); continue; }
    const { tag, attrs } = token;
    if (token.type === 'open') {
      if (tag === 'table') {
        const parentTable = stack.at(-1);
        const node = { index: tables.length, id: attrs.id ?? '', attrs, parent: parentTable ? parentTable.node.index : null,
          position: position++, rows: [] };
        tables.push(node);
        if (parentTable?.cell) parentTable.cell.tables.push(node.index);
        stack.push({ node, row: null, cell: null });
      } else if (tag === 'tr' && stack.length) {
        const t = stack.at(-1);
        closeRow(t);
        t.row = { attrs, cells: [] };
      } else if ((tag === 'td' || tag === 'th') && stack.length) {
        const t = stack.at(-1);
        closeCell(t);
        t.row ??= { attrs: {}, cells: [] };
        t.cell = { kind: tag, attrs, parts: [], links: [], tables: [] };
      } else if (tag === 'a') {
        link = { href: attrs.href ?? '', parts: [], position: position++, table: stack.at(-1)?.node.index ?? null };
        if (attrs.href) cell()?.links.push(link);
      } else if (tag === 'img' && attrs.alt) {
        appendText(` ${attrs.alt} `);
      } else if (tag === 'br' || tag === 'p' || tag === 'div' || tag === 'li') {
        appendText(' ');
      } else if (tag === 'input' && (attrs.type ?? '').toLowerCase() === 'hidden' && attrs.name) {
        hidden[attrs.name] = attrs.value ?? '';
      } else if(tag==='input' && cell()){
        (cell().inputs??=[]).push(attrs);
      } else if (tag === 'select') {
        select = { id: attrs.id ?? '', name: attrs.name ?? '', attrs, options: [], value: '' };
        selects.push(select);
      } else if (tag === 'option' && select) {
        option = { value: attrs.value ?? '', parts: [], selected: 'selected' in attrs };
        select.options.push(option);
      } else if (tag === 'title') {
        inTitle = true;
      }
      if (/^(h[1-6]|b|strong|label)$/.test(tag)) open.push(tag);
    } else {
      if (/^(h[1-6]|b|strong|label)$/.test(tag)) { const i = open.lastIndexOf(tag); if (i >= 0) open.splice(i, 1); }
      if (tag === 'table' && stack.length) {
        const t = stack.pop();
        closeRow(t);
        t.node.endPosition = position++;
      } else if (tag === 'tr' && stack.length) {
        closeRow(stack.at(-1));
      } else if ((tag === 'td' || tag === 'th') && stack.length) {
        closeCell(stack.at(-1));
      } else if (tag === 'a' && link) {
        link.text = clean(link.parts.join(''));
        delete link.parts;
        if (link.href) links.push(link);
        link = null;
      } else if (tag === 'option' && option) {
        option.text = clean(option.parts.join(''));
        delete option.parts;
        option = null;
      } else if (tag === 'select' && select) {
        select = null;
      } else if (tag === 'title') {
        inTitle = false;
      }
    }
  }
  while (stack.length) { const t = stack.pop(); closeRow(t); t.node.endPosition = position++; }
  if (link) { link.text = clean(link.parts.join('')); delete link.parts; if (link.href) links.push(link); }
  for (const s of selects) {
    for (const o of s.options) if (o.parts) { o.text = clean(o.parts.join('')); delete o.parts; }
    s.value = (s.options.find(o => o.selected) ?? s.options[0])?.value ?? '';
  }
  return { title: clean(title), tables, links, hidden, selects, texts };
}

export function rowTexts(row) {
  return row.cells.map(c => c.text);
}

/** First row whose cells are all <th>, or null. */
export function headerRow(table) {
  return table.rows.find(r => r.cells.length && r.cells.every(c => c.kind === 'th')) ?? null;
}

export function dataRows(table) {
  return table.rows.filter(r => r.cells.length && !r.cells.every(c => c.kind === 'th'));
}
