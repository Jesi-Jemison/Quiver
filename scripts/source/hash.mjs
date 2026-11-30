import { createHash } from 'node:crypto';

export const sha256 = data => createHash('sha256').update(data).digest('hex');

/**
 * Archer's Diary event ids. Results links use a 37-character id ("0" + GUID),
 * while EventEnrol (register) links use the bare 36-character GUID. Both reduce
 * to the same lower-case GUID.
 */
export function eventGuid(id) {
  const s = String(id ?? '').trim().toLowerCase();
  if (/^0[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(s)) return s.slice(1);
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(s)) return s;
  return null;
}
