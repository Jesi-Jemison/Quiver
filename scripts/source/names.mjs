// Person-name handling. Registers show "Surname, Given"; results pages usually show
// "Given Surname". Both reduce to the same comparison key.

export function nameKey(raw) {
  let s = String(raw ?? '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
  const comma = s.match(/^([^,]+),\s*(.+)$/);
  if (comma) s = `${comma[2]} ${comma[1]}`;
  return s.replace(/[^a-z0-9' -]/g, ' ').replace(/['-]/g, '').split(/\s+/).filter(Boolean).sort().join(' ');
}

/** Normalised tokens in "Given … Surname" order. */
function parts(raw) {
  return displayName(raw).normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/['-]/g, '').replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(Boolean);
}

/** "Surname, Given" → "Given Surname"; other formats unchanged. */
export function displayName(raw) {
  const s = String(raw ?? '').replace(/\s+/g, ' ').trim();
  const comma = s.match(/^([^,]+),\s*(.+)$/);
  return comma ? `${comma[2]} ${comma[1]}` : s;
}

/**
 * Suggest a member for a source name. Only an exact alias/name key is "confirmed";
 * everything else is a suggestion for an organiser to accept.
 * @param {string} name
 * @param {{id:string, name:string, aliases?:string[]}[]} members
 */
export function matchMember(name, members) {
  const k = nameKey(name);
  const exact = members.filter(m => [m.name, ...(m.aliases ?? [])].some(a => nameKey(a) === k));
  if (exact.length === 1) return { memberId: exact[0].id, method: 'exact_name', confidence: 'confirmed' };
  if (exact.length > 1) return { memberId: null, method: 'ambiguous', confidence: 'review', candidates: exact.map(m => m.id) };
  const source = parts(name);
  const partial = source.length < 2 ? [] : members.filter(m => {
    const p = parts(m.name);
    return p.length >= 2 && p.at(-1) === source.at(-1) && p[0][0] === source[0][0];
  });
  if (partial.length === 1) return { memberId: partial[0].id, method: 'surname_and_initial', confidence: 'suggested' };
  return { memberId: null, method: 'none', confidence: 'new_person' };
}
