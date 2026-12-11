import fs from 'node:fs';

export function loadGym(file) {
  const gym = JSON.parse(fs.readFileSync(file, 'utf8'));
  delete gym._readme;
  return gym;
}

/** Paths of values that still contain a TODO placeholder, e.g. "plans[0].price". */
export function findPlaceholders(value, at = '') {
  if (typeof value === 'string') return /\bTODO\b/.test(value) ? [at || '(root)'] : [];
  if (Array.isArray(value)) return value.flatMap((v, i) => findPlaceholders(v, `${at}[${i}]`));
  if (value && typeof value === 'object') {
    return Object.entries(value).flatMap(([k, v]) => findPlaceholders(v, at ? `${at}.${k}` : k));
  }
  return [];
}

/** "TODO: ₹1,500" → "₹1,500" (for the sample brochure). */
export const stripTodo = (s) => String(s ?? '').replace(/^\s*TODO:?\s*/i, '').trim();

/** A copy of the gym details with every TODO placeholder removed (unknown = empty). */
export function withoutPlaceholders(value) {
  if (typeof value === 'string') return /\bTODO\b/.test(value) ? '' : value;
  if (Array.isArray(value)) {
    return value.map(withoutPlaceholders).filter((v) => (typeof v === 'string' ? v : v && Object.values(v).some(Boolean)));
  }
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, withoutPlaceholders(v)]));
  }
  return value;
}

/** What still has to be filled in before the bot can answer about the gym properly. */
export function gymGaps(gym) {
  const g = withoutPlaceholders(gym);
  const gaps = [];
  if (!g.name) gaps.push('Gym name');
  if (!g.address && !g.city) gaps.push('Address');
  if (!g.timings?.length) gaps.push('Timings');
  if (!g.plans?.some((p) => p.name && p.price)) gaps.push('Membership prices');
  const left = findPlaceholders(gym).length;
  if (left) gaps.push(`${left} sample value${left === 1 ? '' : 's'} still to replace`);
  return gaps;
}
