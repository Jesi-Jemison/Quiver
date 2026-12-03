// Archer's Diary ViewScoresheet.aspx parser, ported from the old dashboard where it
// was validated on 3,005 production ends (0 total mismatches with X=10, M=0).
const clean = value => String(value ?? '').normalize('NFKC').replace(/\s+/gu, ' ').trim();

/**
 * Club-confirmed letter marks (Jesi, 26 November 2026). See docs/scorecard-marks.md.
 * X is an inner ten: it scores 10 and is also counted separately for X-count
 * recognition and tie-breaks. M is a miss and scores 0. Any other non-numeric
 * mark stays 'unmapped' until it is reviewed.
 */
export const MARK_MAP_VERSION = 'swfa-marks-1';
export const SCORECARD_PARSER_VERSION = 'quiver-scorecard-5'; // swfa-scorecard-3 + target face split, stage counts, card header
export const LETTER_MARKS = Object.freeze({
  X: Object.freeze({ score: 10, meaning: 'inner_ten' }),
  M: Object.freeze({ score: 0, meaning: 'miss' })
});

const isX = arrow => arrow.mark_type === 'scored' && String(arrow.source_mark).toUpperCase() === 'X';
const isMiss = arrow => arrow.mark_type === 'scored' && String(arrow.source_mark).toUpperCase() === 'M';
const calculatedTotal = arrows => arrows.every(arrow => arrow.mark_type === 'scored')
  ? arrows.reduce((sum, arrow) => sum + arrow.normalized_score, 0)
  : null;

function markCounts(arrows) {
  const scored = arrows.filter(arrow => arrow.mark_type === 'scored');
  return {
    x_count: scored.filter(isX).length,
    tens_including_x: scored.filter(arrow => arrow.normalized_score === 10).length,
    miss_count: scored.filter(isMiss).length
  };
}

const entities = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", '#39': "'" };
function decodeEntities(value) {
  return value.replace(/&(#x[\da-f]+|#\d+|[a-z]+);?/giu, (match, entity) => {
    if (entity[0] === '#') {
      const hex = entity[1]?.toLowerCase() === 'x';
      const code = Number.parseInt(entity.slice(hex ? 2 : 1), hex ? 16 : 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : match;
    }
    return entities[entity.toLowerCase()] ?? match;
  });
}

function attributes(tag) {
  return Object.fromEntries([...tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gu)]
    .map(match => [match[1].toLowerCase(), match[2] ?? match[3] ?? match[4] ?? '']));
}

function scoreTables(html) {
  const tables = [];
  const open = /<table\b[^>]*>/giu;
  let match;
  while ((match = open.exec(html))) {
    if (attributes(match[0]).id !== 'ctl04_tblScoresheet') continue;
    const token = /<\/table\s*>|<table\b[^>]*>/giu;
    token.lastIndex = open.lastIndex;
    let depth = 1;
    let close;
    while ((close = token.exec(html))) {
      depth += /^<table\b/iu.test(close[0]) ? 1 : -1;
      if (depth === 0) break;
    }
    if (!close) throw new Error('Unclosed score table');
    tables.push(html.slice(open.lastIndex, close.index));
    open.lastIndex = token.lastIndex;
  }
  return tables;
}

function cellText(html) {
  const withoutHidden = html.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/giu, ' ');
  return clean(decodeEntities(withoutHidden.replace(/<[^>]*>/gu, ' ')));
}

function rowsOf(tableHtml) {
  return [...tableHtml.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr\s*>/giu)].map(row =>
    [...row[1].matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]\s*>/giu)].map(cell => cellText(cell[1])));
}

/**
 * "WA 122cm" → { target_type: 'WA', face_cm: 122, face_variant: null }.
 * Also "WA 40cm (3 spot)", "WA 80cm (6 ring)", "122cm No X". WA = World Archery face;
 * the size is the face diameter. The original text is always kept as `raw`.
 */
export function splitTargetFace(text) {
  const raw = clean(text);
  const size = raw.match(/(\d+(?:\.\d+)?)\s*cm\b/i);
  const type = raw.replace(/\(.*?\)/g, '').replace(/(\d+(?:\.\d+)?)\s*cm\b/i, '').replace(/\bno\s*x\b/i, '').trim();
  const variant = raw.match(/\(([^)]+)\)/)?.[1] ?? raw.match(/\bno\s*x\b/i)?.[0] ?? null;
  return { raw, target_type: type || null, face_cm: size ? Number(size[1]) : null, face_variant: variant ? clean(variant) : null };
}

/** Source summary row under each distance: "10's/X's 2 X's 0 Total: 196". */
function stageCounts(summaryRows) {
  const out = { tens_including_x: null, x_count: null, total: null };
  for (const cells of summaryRows) {
    cells.forEach((cell, i) => {
      const next = Number(cells[i + 1]);
      if (/^10'?s\s*\/\s*x'?s$/i.test(cell) && Number.isFinite(next)) out.tens_including_x = next;
      else if (/^x'?s$/i.test(cell) && Number.isFinite(next)) out.x_count = next;
      else if (/^total:?$/i.test(cell) && Number.isFinite(next)) out.total = next;
    });
  }
  return out;
}

/**
 * Card header above the first score table: archer, event, date, round, category
 * ("Robin Fletcher / SWFA 42 - Non League / 29/11/2026 / Grange / Under 21 Female Recurve").
 * Anchored on the last date before the score tables; null if the layout differs.
 */
export function scorecardHeader(html) {
  const start = html.search(/<table\b[^>]*id=["']?ctl04_tblScoresheet/i);
  const before = (start > 0 ? html.slice(0, start) : '').replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/giu, ' ');
  const items = before.split(/<[^>]*>/).map(t => clean(decodeEntities(t))).filter(Boolean);
  const at = items.findLastIndex(t => /^\d{1,2}\/\d{1,2}\/\d{4}$/.test(t));
  if (at < 2) return null;
  return { archer: items[at - 2], event: items[at - 1], date: items[at], round: items[at + 1] ?? null, category: items[at + 2] ?? null };
}

function parseStage(rows, stageIndex, sourceTableIndex) {
  const header = rows[0] ?? [];
  const distance = header[0]?.match(/distance\s*:\s*(\d+(?:\.\d+)?)\s*m/i);
  if (!distance || header.length < 4 || !/^(?:WA\b|\d+(?:\.\d+)?\s*cm\b)/i.test(header[1] ?? '')) {
    throw new Error(`Unrecognised score table header at table ${sourceTableIndex}`);
  }
  const endRows = [];
  const sourceSummaryRows = [];
  for (const sourceCells of rows.slice(1)) {
    const label = clean(sourceCells[0]);
    const endLabel = label.match(/^(\d+)$/);
    if (!endLabel) {
      if (label) sourceSummaryRows.push(sourceCells);
      continue;
    }
    endRows.push({ sourceCells, label, arrowCountLabel: Number(endLabel[1]) });
  }
  if (!endRows.length) throw new Error(`No end rows found in table ${sourceTableIndex}`);

  // Archer's Diary labels these rows with a cumulative arrow count: 3, 6, 9... or 6, 12, 18...
  // Infer the layout from that sequence and reject gaps or mixed widths instead of guessing.
  const arrowsPerEnd = endRows[0].arrowCountLabel;
  if (![3, 6].includes(arrowsPerEnd) ||
      endRows.some((row, index) => row.arrowCountLabel !== (index + 1) * arrowsPerEnd)) {
    throw new Error(`Unrecognised end-label sequence in table ${sourceTableIndex}`);
  }

  const ends = endRows.map(({ sourceCells, label, arrowCountLabel }) => {
    if (sourceCells.length > 1 && sourceCells.length < arrowsPerEnd + 1) {
      throw new Error(`Unexpected arrow-cell width for end ${label} in table ${sourceTableIndex}`);
    }
    const arrowTokens = sourceCells.slice(1, 1 + arrowsPerEnd);
    const arrows = Array.from({ length: arrowsPerEnd }, (_, index) => {
      const raw = arrowTokens[index] ?? '';
      const mark = clean(raw);
      if (!mark) return { arrow_number: index + 1, source_mark: null, normalized_score: null, mark_type: 'blank', source_cell: { raw: raw ?? '' } };
      if (/^\d{1,2}$/u.test(mark) && Number(mark) <= 10) {
        return { arrow_number: index + 1, source_mark: mark, normalized_score: Number(mark), mark_type: 'scored', source_cell: { raw } };
      }
      const letter = LETTER_MARKS[mark.toUpperCase()];
      if (letter) {
        // The raw letter stays in source_mark, so X (inner ten) and M (miss)
        // remain distinguishable from a plain 10 or 0 for X counts and tie-breaks.
        return { arrow_number: index + 1, source_mark: mark, normalized_score: letter.score, mark_type: 'scored', source_cell: { raw } };
      }
      return { arrow_number: index + 1, source_mark: mark, normalized_score: null, mark_type: 'unmapped', source_cell: { raw } };
    });
    const tail = sourceCells.slice(1 + arrowsPerEnd);
    return {
      end_number: arrowCountLabel / arrowsPerEnd,
      source_end_label: label,
      source_totals: { end_score: tail[0] ?? null, cumulative_score: tail[1] ?? null, average: tail[2] ?? null, notes: tail.slice(3) },
      calculated_total: calculatedTotal(arrows),
      arrows
    };
  });
  return {
    stage_index: stageIndex,
    distance_m: Number(distance[1]),
    target_face: header[1],
    target: splitTargetFace(header[1]),
    expected_end_count: ends.length,
    arrows_per_end: arrowsPerEnd,
    source_table_index: sourceTableIndex,
    source_totals: { summary_rows: sourceSummaryRows, ...stageCounts(sourceSummaryRows) },
    ends
  };
}
export function parseScorecardHtml(html) {
  if (typeof html !== 'string' || !html.trim()) throw new Error('Scorecard HTML is required');
  const sourceTables = scoreTables(html);
  if (!sourceTables.length) throw new Error('No source score tables found');
  const stages = sourceTables.map((table, index) => parseStage(rowsOf(table), index + 1, index + 1));
  const marks = stages.flatMap(stage => stage.ends.flatMap(end => end.arrows));
  const invalidReason = html.match(/Invalid:\s*([^<\r\n]+)/iu)?.[1]?.trim() ?? null;
  const captureState = invalidReason && /incomplete/i.test(invalidReason)
    ? 'partial'
    : marks.every(mark => mark.mark_type === 'blank') ? 'blank' : 'complete';
  return {
    parser_version: SCORECARD_PARSER_VERSION,
    mark_map_version: MARK_MAP_VERSION,
    capture_state: captureState,
    source_validity_status: invalidReason ? 'invalid' : 'unknown',
    source_validity: invalidReason,
    header: scorecardHeader(html),
    stages,
    totals: scorecardTotals(stages)
  };
}

/** Count slots and calculate totals for parsed stages. Source-displayed totals are never touched. */
export function scorecardTotals(stages) {
  const marks = stages.flatMap(stage => stage.ends.flatMap(end => end.arrows));
  const stageTotals = stages.map(stage => {
    const ends = stage.ends.map(end => calculatedTotal(end.arrows));
    return {
      stage_index: stage.stage_index,
      calculated_total: ends.every(total => total !== null) ? ends.reduce((sum, total) => sum + total, 0) : null,
      ...markCounts(stage.ends.flatMap(end => end.arrows))
    };
  });
  return {
    arrow_slots: marks.length,
    recorded_marks: marks.filter(mark => mark.mark_type !== 'blank').length,
    blank_slots: marks.filter(mark => mark.mark_type === 'blank').length,
    unmapped_marks: marks.filter(mark => mark.mark_type === 'unmapped').length,
    // Calculated only when every arrow slot on the card has a known value;
    // a blank or unreviewed mark makes the card total not calculable (null, never 0).
    calculated_total: stageTotals.every(stage => stage.calculated_total !== null)
      ? stageTotals.reduce((sum, stage) => sum + stage.calculated_total, 0) : null,
    ...markCounts(marks),
    stages: stageTotals
  };
}
