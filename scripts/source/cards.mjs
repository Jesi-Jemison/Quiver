// Turns a parsed Archer's Diary scoresheet into proposed quiver_scorecards and
// quiver_ends rows, in the same shape as the workbook import:
//  - arrow_1..arrow_6 keep the source mark exactly ('X', 'M', '10', '7'…); 3-arrow ends leave 4–6 null.
//  - X = 10 and M = 0 for totals; blanks and unknown marks are never misses.
//  - An end is 'Verified' only when every slot is scored and the calculated end
//    total equals the end total Archer's Diary displays.

import { sha256 } from './hash.mjs';

export const CARD_MAPPER_VERSION = 'quiver-card-map-2';

const id24 = (...parts) => sha256(['quiver-source', ...parts].join('|')).slice(0, 24);
const num = v => (v === null || v === undefined || String(v).trim() === '' || Number.isNaN(Number(v)) ? null : Number(v));

export function cardId(scorecardUrl) {
  return id24('card', scorecardUrl);
}

/**
 * @param parsed output of parseScorecardHtml
 * @param result the proposed/current quiver_results row (member_number, event_key, round_name…)
 */
export function mapScorecard(parsed, result, { scorecardUrl, sourceName, captureSha256=null }) {
  const card_id = cardId(scorecardUrl);
  const review = [];
  const ends = [];
  const notes = [];
  let line = 0;
  for (const stage of parsed.stages) {
    for (const end of stage.ends) {
      line += 1;
      const marks = end.arrows.map(a => a.source_mark);
      const sourceNotes=end.source_totals.notes.filter(Boolean);
      if(sourceNotes.length)notes.push({line_number:line,marks:Array.from({length:6},(_,i)=>marks[i]??null),notes:sourceNotes});
      const scored = end.arrows.every(a => a.mark_type === 'scored');
      const shown = num(end.source_totals.end_score);
      const matches = scored && shown !== null && end.calculated_total === shown;
      if (scored && shown !== null && !matches) {
        review.push({ code: 'end_total_mismatch', detail: `card ${card_id} end ${line}: arrows add to ${end.calculated_total}, source shows ${shown}` });
      }
      const unmapped = end.arrows.filter(a => a.mark_type === 'unmapped').map(a => a.source_mark);
      if (unmapped.length) review.push({ code: 'unmapped_arrow_mark', detail: `card ${card_id} end ${line}: ${unmapped.join(', ')}` });
      const recorded = end.arrows.filter(a => a.mark_type === 'scored');
      ends.push({
        end_id: id24('end', card_id, stage.stage_index, end.end_number),
        card_id, member_number: result.member_number, round_name: result.round_name,
        distance: `${stage.distance_m}m`, target: stage.target_face, end_number: end.end_number,
        arrow_1: marks[0] ?? null, arrow_2: marks[1] ?? null, arrow_3: marks[2] ?? null,
        arrow_4: marks[3] ?? null, arrow_5: marks[4] ?? null, arrow_6: marks[5] ?? null,
        end_score: shown ?? end.calculated_total,
        cumulative_score: num(end.source_totals.cumulative_score),
        average: num(end.source_totals.average) ?? (recorded.length ? Math.round(recorded.reduce((s, a) => s + a.normalized_score, 0) / recorded.length * 100) / 100 : null),
        verification: matches ? 'Verified' : scored ? 'Needs review' : 'Blank / incomplete',
        line_number: line
      });
    }
  }
  // One row per distance: target type and face size kept as separate fields, plus the
  // source's own 10s/X counts, checked against the arrows.
  const stages = parsed.stages.map(stage => {
    const arrows = stage.ends.flatMap(e => e.arrows).filter(a => a.mark_type === 'scored');
    const tens = arrows.filter(a => a.normalized_score === 10).length;
    const xs = arrows.filter(a => String(a.source_mark).toUpperCase() === 'X').length;
    const src = stage.source_totals;
    if (src.tens_including_x !== null && src.tens_including_x !== tens) review.push({ code: 'stage_tens_mismatch', detail: `card ${card_id} distance ${stage.stage_index}: arrows have ${tens} tens, source says ${src.tens_including_x}` });
    if (src.x_count !== null && src.x_count !== xs) review.push({ code: 'stage_x_mismatch', detail: `card ${card_id} distance ${stage.stage_index}: arrows have ${xs} X, source says ${src.x_count}` });
    const calc = parsed.totals.stages.find(t => t.stage_index === stage.stage_index)?.calculated_total ?? null;
    return {
      stage_id: id24('stage', card_id, stage.stage_index), card_id, stage_index: stage.stage_index,
      round_name: result.round_name, distance_m: stage.distance_m,source_scorecard_url:scorecardUrl,source_stage_index:stage.stage_index,source_capture_sha256:captureSha256,
      target_face_raw: stage.target.raw, target_type: stage.target.target_type, target_face_cm: stage.target.face_cm, target_face_variant: stage.target.face_variant,
      arrows_per_end: stage.arrows_per_end, end_count: stage.ends.length,
      source_tens_including_x: src.tens_including_x, source_x_count: src.x_count, source_total: src.total,
      calculated_tens_including_x: tens, calculated_x_count: xs, calculated_total: calc
    };
  });
  if (parsed.header?.round && result.round_name && parsed.header.round !== result.round_name) {
    review.push({ code: 'card_round_mismatch', detail: `card ${card_id}: card says ${parsed.header.round}, result says ${result.round_name}` });
  }
  const verified = ends.filter(e => e.verification === 'Verified');
  const verifiedArrows = verified.reduce((n, e) => n + [e.arrow_1, e.arrow_2, e.arrow_3, e.arrow_4, e.arrow_5, e.arrow_6].filter(m => m !== null).length, 0);
  const cardTotal = parsed.totals.calculated_total;
  if (cardTotal !== null && result.score && cardTotal !== Number(result.score)) {
    review.push({ code: 'card_total_mismatch', detail: `card ${card_id}: arrows add to ${cardTotal}, result total is ${result.score}` });
  }
  const card = {
    card_id, member_number: result.member_number, member_name: result.member_name, event_key: result.event_key,
    event_date: result.event_date, event_name: result.event_name, event_id: result.event_id,
    original_recorded_name: sourceName ?? result.member_name, reported_end_count: ends.length,
    scorecard_url: scorecardUrl, scorecard_urls: [scorecardUrl], expanded_end_count: ends.length,
    verified_end_count: verified.length, ends_needing_review: ends.length - verified.length, link_method: 'scorecard URL'
  };
  const resultStats = {
    verified_arrows: verifiedArrows,
    verified_arrow_points: verified.reduce((n, e) => n + Number(e.end_score), 0),
    verified_ends: verified.length,
    ends_needing_review: ends.length - verified.length
  };
  return { card, ends, stages, notes, header: parsed.header, resultStats, review, validity: parsed.source_validity, captureState: parsed.capture_state };
}

/** Workbook snapshots sometimes joined several source URLs with a literal pipe. */
export function scorecardUrls(card){return [...new Set([card.scorecard_url,...(card.scorecard_urls||[])].filter(Boolean).flatMap(value=>String(value).split(/\s*\|\s*/)).map(v=>v.trim()).filter(Boolean))];}
