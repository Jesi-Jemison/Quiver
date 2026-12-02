// Polite, read-only fetching from archersdiary.com. Uses Node's built-in fetch.
// Club filtering on UpcomingEvents.aspx and eventresults.aspx is an ASP.NET
// postback (Country → State → Club), so we replay the form like a browser would.
// Every page fetched is saved raw, by SHA-256, before it is parsed.

import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseHtml } from './html.mjs';
import { sha256 } from './hash.mjs';

export const HOST = 'https://archersdiary.com';
export const CLUB = { country: 'Australia', state: 'Archery NSW', club: 'Shirewood Forest Archers' };
const USER_AGENT = 'Quiver SWFA results reader/2.0 (polite public-results retrieval)';
const DELAY_MS = 1100;

const sleep = ms => new Promise(r => setTimeout(r, ms));

export class Session {
  constructor({ captureDir, fetchImpl = globalThis.fetch, delayMs = DELAY_MS } = {}) {
    this.cookies = new Map();
    this.captureDir = captureDir;
    this.fetch = fetchImpl;
    this.delayMs = delayMs;
    this.captures = [];
    this.lastRequest = 0;
  }

  async request(url, { form, referer } = {}) {
    const wait = this.lastRequest + this.delayMs - Date.now();
    if (wait > 0) await sleep(wait);
    let lastError;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        this.lastRequest = Date.now();
        const response = await this.fetch(url, {
          method: form ? 'POST' : 'GET',
          redirect: 'follow',
          headers: {
            'User-Agent': USER_AGENT, Accept: 'text/html,application/xhtml+xml,*/*;q=0.8',
            ...(referer ? { Referer: referer } : {}),
            ...(this.cookies.size ? { Cookie: [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; ') } : {}),
            ...(form ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {})
          },
          body: form ? new URLSearchParams(form).toString() : undefined
        });
        for (const header of response.headers.getSetCookie?.() ?? []) {
          const [pair] = header.split(';');
          const i = pair.indexOf('=');
          if (i > 0) this.cookies.set(pair.slice(0, i).trim(), pair.slice(i + 1).trim());
        }
        const body = await response.text();
        if (!response.ok || !/html/i.test(response.headers.get('content-type') ?? '') || body.length < 500) {
          throw new Error(`Unexpected response from ${url}: HTTP ${response.status}, ${body.length} bytes`);
        }
        await this.save(url, body, form ? 'postback' : 'get');
        return body;
      } catch (error) {
        lastError = error;
        if (attempt < 2) await sleep(2000 * 2 ** attempt);
      }
    }
    throw lastError;
  }

  async save(url, body, method) {
    const hash = sha256(body);
    const record = { url, method, sha256: hash, bytes: Buffer.byteLength(body), fetchedAt: new Date().toISOString() };
    this.captures.push(record);
    if (this.captureDir) {
      await mkdir(this.captureDir, { recursive: true, mode: 0o700 });
      await writeFile(join(this.captureDir, `${hash}.html`), body, { mode: 0o600 });
    }
    return record;
  }
}

function findSelect(page, pattern, label) {
  return page.selects.find(s => pattern.test(`${s.id} ${s.name}`)) ??
    page.selects.find(s => s.options.some(o => o.text.toLowerCase() === label.toLowerCase()));
}

/**
 * Apply Country → State → Club (→ extra) filters by postback.
 * `steps` is a list of [idPattern, optionLabel]. Returns the final HTML.
 */
export async function applyFilters(session, url, steps) {
  let html = await session.request(url);
  for (const [pattern, label] of steps) {
    const page = parseHtml(html);
    const select = findSelect(page, pattern, label);
    if (!select) throw new Error(`Filter not found on ${url}: ${pattern}`);
    const option = select.options.find(o => o.text.toLowerCase() === label.toLowerCase());
    if (!option) throw new Error(`Option "${label}" not offered on ${url} (have: ${select.options.map(o => o.text).join(', ')})`);
    if (select.value === option.value) continue;
    const form = { ...page.hidden, __EVENTTARGET: select.name, __EVENTARGUMENT: '' };
    for (const s of page.selects) if (s.name) form[s.name] = s.value;
    form[select.name] = option.value;
    html = await session.request(url, { form, referer: url });
  }
  return html;
}

export const UPCOMING_FILTERS = [
  [/ddlCountry/i, CLUB.country], [/ddlState|ddlRGB/i, CLUB.state], [/ddlClub/i, CLUB.club]
];

export async function fetchUpcoming(session) {
  return applyFilters(session, `${HOST}/UpcomingEvents.aspx`, UPCOMING_FILTERS);
}

// EventResults.aspx calls the club filter "Organiser" and adds a Year filter.
export const RESULTS_LIST_FILTERS = year => [
  [/ddlCountry/i, CLUB.country], [/ddlState|ddlRGB/i, CLUB.state], [/ddlClub|ddlOrgani[sz]er/i, CLUB.club], [/ddlYear/i, String(year)]
];

export async function fetchEventResultsList(session, year) {
  return applyFilters(session, `${HOST}/EventResults.aspx`, RESULTS_LIST_FILTERS(year));
}

export async function fetchResultsPage(session, url) {
  const u = new URL(url, HOST);
  if (u.origin !== HOST || !/^\/ViewResults\.aspx$/i.test(u.pathname)) throw new Error(`Not a results URL: ${url}`);
  return session.request(u.href);
}
