#!/usr/bin/env node
// Dependency-free private source archive and export pilot. Never writes dashboard tables.
import { createHash, randomUUID } from 'node:crypto';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
export const VERSION = 'quiver-source-1';
export const digest = value => createHash('sha256').update(value).digest('hex');
export function sourceUrl(value) {
  const u = new URL(value);
  if (u.protocol !== 'https:' || !['archersdiary.com', 'www.archersdiary.com'].includes(u.hostname.toLowerCase()) || u.username || u.password || u.port) throw Error('Only public HTTPS Archer\'s Diary source URLs are supported');
  u.hostname = 'archersdiary.com'; u.hash = ''; u.searchParams.sort(); return u.href;
}
function decode(value) {
  return value.replace(/&#(x[0-9a-f]+|\d+);/gi, (_, n) => { const c = n[0].toLowerCase() === 'x' ? parseInt(n.slice(1), 16) : Number(n); return c <= 0x10ffff ? String.fromCodePoint(c) : '\ufffd'; })
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
}
const plain = html => decode(html.replace(/<script\b[\s\S]*?<\/script>/gi, '').replace(/<style\b[\s\S]*?<\/style>/gi, '').replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
export function parsePage(html, url) {
  url = sourceUrl(url);
  const tables = [], links = [], exceptions = []; let heading = '', index = 0;
  // Capture tables without guessing column meaning. Complex grids stay reviewable.
  const tokens = html.matchAll(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>|<table\b[^>]*>([\s\S]*?)<\/table>/gi);
  for (const token of tokens) {
    if (token[1]) { heading = plain(token[2]); continue; }
    const table_key = digest(url + '/table/' + index++), rows = []; let rowIndex = 0;
    const complex = /\b(?:rowspan|colspan)\s*=|<table\b/i.test(token[3]);
    for (const row of token[3].matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
      const cells = [...row[1].matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)].map(c => plain(c[1]));
      if (cells.length) rows.push({ source_record_key: digest(table_key + '/' + rowIndex), parent_key: table_key, row_index: rowIndex++, cells, heading_text: heading });
    }
    tables.push({ table_key, heading_text: heading, rows, status: complex ? 'complex-grid-review' : 'captured-unmapped' });
    if (complex) exceptions.push({ parent_key: table_key, code: 'complex_grid', detail: 'Preserve raw HTML; map spans/nested tables before promotion' });
  }
  for (const a of html.matchAll(/<a\b[^>]*href\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    try { const target = sourceUrl(new URL(decode(a[1]), url).href); if (!links.some(l => l.url === target)) links.push({ url: target, label: plain(a[2]) }); } catch { /* Unsupported/auth/javascript links are not followed. */ }
  }
  if (!tables.length) exceptions.push({ code: 'no_tables', detail: 'Could be unpublished data, unsupported page or rendering required; not evidence of zero results' });
  return { tables, links, exceptions };
}
export async function collect(url, { fetcher = fetch, now = () => new Date().toISOString(), run_id = randomUUID(), pause = ms => new Promise(r => setTimeout(r, ms)) } = {}) {
  url = sourceUrl(url); const start = performance.now(); let response;
  // Do not automatically follow redirects into authentication or another host.
  for (let i = 0; i < 4; i++) {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        response = await fetcher(url, { redirect: 'manual', signal: AbortSignal.timeout(10000), headers: { 'user-agent': 'QUIVER-source-review/1' } });
      } catch (e) { if (attempt === 2) throw e; await pause(1000 * (attempt + 1)); continue; }
      if (attempt === 2 || ![429, 500, 502, 503, 504].includes(response.status)) break;
      const retry = Number(response.headers.get('retry-after'));
      // Long rate-limit windows require a later run rather than holding a lease.
      if (retry > 10) throw Error('Source rate limit requires a later retry');
      await pause(Number.isFinite(retry) && retry > 0 ? retry * 1000 : 1000 * (attempt + 1));
    }
    if (response.status >= 300 && response.status < 400) { url = sourceUrl(new URL(response.headers.get('location'), url).href); continue; }
    break;
  }
  if (!response?.ok) throw Error('Source HTTP ' + response?.status + '; existing valid data retained');
  const type = response.headers.get('content-type') || '';
  if (!type.includes('text/html')) throw Error('Expected public HTML source');
  const body = await response.text();
  if (Buffer.byteLength(body) > 8 * 1024 * 1024) throw Error('Source exceeds pilot page limit');
  if (/type\s*=\s*["']password["']/i.test(body)) throw Error('Authentication page detected; no collection');
  const parsed = parsePage(body, url);
  return { schema_version: 1, parser_version: VERSION, run_id, source_url: url, http_status: response.status,
    collected_at: now(), content_hash: digest(body), elapsed_ms: Math.round(performance.now() - start), body, ...parsed };
}
export function validateSnapshot(snapshot) {
  const issues = [];
  if (snapshot.parser_version !== VERSION || digest(snapshot.body || '') !== snapshot.content_hash) issues.push('Snapshot checksum or parser version mismatch');
  try { sourceUrl(snapshot.source_url); } catch { issues.push('Unsupported source URL'); }
  if (!snapshot.run_id || !Number.isFinite(Date.parse(snapshot.collected_at))) issues.push('Missing collection provenance');
  return issues;
}
export function csv(rows, headers) {
  const cell = value => {
    let s = typeof value === 'object' && value !== null ? JSON.stringify(value) : String(value ?? '');
    // Stop spreadsheet formula execution while retaining original values in JSON snapshots.
    if (/^[\s]*[=+@-]/.test(s)) s = "'" + s;
    return '"' + s.replaceAll('"', '""') + '"';
  };
  return '\ufeff' + [headers.map(cell).join(','), ...rows.map(r => headers.map(k => cell(r[k])).join(','))].join('\r\n') + '\r\n';
}
export async function exportSnapshot(snapshot, directory) {
  const errors = validateSnapshot(snapshot); if (errors.length) throw Error(errors.join('; '));
  const parsed = parsePage(snapshot.body, snapshot.source_url), prefix = snapshot.content_hash.slice(0, 16);
  await mkdir(directory, { recursive: true });
  const provenance = { source_url: snapshot.source_url, content_hash: snapshot.content_hash, collected_at: snapshot.collected_at, run_id: snapshot.run_id, schema_version: 1, parser_version: VERSION };
  const files = [];
  async function save(name, rows, fields, grain) {
    const path = join(directory, prefix + '-' + name + '.csv');
    await writeFile(path, csv(rows.map(r => ({ ...provenance, grain, ...r })), [...Object.keys(provenance), 'grain', ...fields]), { mode: 0o600 }); files.push(path);
  }
  await save('source-page', [{ source_record_key: digest(snapshot.source_url), http_status: snapshot.http_status }], ['source_record_key', 'http_status'], 'source_page');
  await save('sections', parsed.tables.map(t => ({ source_record_key: t.table_key, heading_text: t.heading_text, status: t.status, rows: t.rows.length })), ['source_record_key', 'heading_text', 'status', 'rows'], 'result_section');
  await save('source-rows', parsed.tables.flatMap(t => t.rows), ['source_record_key', 'parent_key', 'row_index', 'heading_text', 'cells'], 'unmapped_source_row');
  await save('exceptions', parsed.exceptions, ['parent_key', 'code', 'detail'], 'exception');
  await save('manifest', [{ source_record_key: snapshot.content_hash, files: files.map(f => f.split(/[\\/]/).pop()) }], ['source_record_key', 'files'], 'manifest');
  return { files, sections: parsed.tables.length, rows: parsed.tables.reduce((n, t) => n + t.rows.length, 0), exceptions: parsed.exceptions.length, status: 'Exported privately; no database write' };
}
export async function main(args = process.argv.slice(2)) {
  const [mode, input, destination = '.private-data/source-pilot'] = args;
  if (!['discover', 'collect', 'csv-only', 'validate', 'replay'].includes(mode) || !input) throw Error('Usage: node scripts/source-pipeline.mjs discover|collect URL [private-output] OR csv-only|validate|replay SNAPSHOT.json [private-output]');
  const out = resolve(destination);
  if (['discover', 'collect'].includes(mode)) {
    const snapshot = await collect(input); await mkdir(out, { recursive: true });
    const path = join(out, snapshot.content_hash + '.json'); await writeFile(path, JSON.stringify(snapshot), { flag: 'wx', mode: 0o600 }).catch(e => { if (e.code !== 'EEXIST') throw e; });
    if (mode === 'discover') { await writeFile(join(out, snapshot.content_hash + '-links.json'), JSON.stringify(snapshot.links, null, 2), { mode: 0o600 }); return { snapshot: path, discovered_links: snapshot.links.length, elapsed_ms: snapshot.elapsed_ms }; }
    return { snapshot: path, ...await exportSnapshot(snapshot, out), elapsed_ms: snapshot.elapsed_ms };
  }
  const snapshot = JSON.parse(await readFile(input, 'utf8')), issues = validateSnapshot(snapshot);
  if (issues.length) throw Error(issues.join('; '));
  return mode === 'validate' ? { valid: true, content_hash: snapshot.content_hash } : exportSnapshot(snapshot, out);
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main().then(r => console.log(JSON.stringify(r, null, 2))).catch(e => { console.error(e.message); process.exitCode = 1; });
