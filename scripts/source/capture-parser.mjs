import { createHash } from 'node:crypto';
import { parseResultsPage, RESULTS_PARSER_VERSION } from './results.mjs';
import { parseScorecardHtml, SCORECARD_PARSER_VERSION } from './scorecard.mjs';

export const CAPTURE_ADAPTER_VERSION = 'quiver-capture-adapter-1';
export const parserVersion = kind => kind === 'results' ? RESULTS_PARSER_VERSION : kind === 'scorecard' ? SCORECARD_PARSER_VERSION : null;
export function parseCapture(capture, bytes) {
  const version = parserVersion(capture.kind);
  if (!version) throw new Error('Unsupported capture kind');
  if (createHash('sha256').update(bytes).digest('hex') !== capture.sha256 || bytes.length !== capture.byte_size) throw new Error('Capture checksum/size mismatch');
  const html = Buffer.from(bytes).toString('utf8');
  let status = 'ok', parsed;
  try {
    if (capture.kind === 'results') {
      parsed = parseResultsPage(html, {sourceUrl: capture.url});
      status = parsed.reviews.length ? 'refused' : parsed.tables.length ? 'ok' : 'shell';
    } else {
      parsed = parseScorecardHtml(html);
    }
  } catch {
    // Raw errors can contain source cells or names. Private captures retain the evidence.
    status = 'refused'; parsed = {error: 'Parser rejected the captured layout'};
  }
  return {adapter_version: CAPTURE_ADAPTER_VERSION, parser_version: version, status, parsed};
}
