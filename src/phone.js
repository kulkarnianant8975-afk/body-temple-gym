/** Digits only, with India's 91 added to bare 10-digit numbers. WhatsApp ids look like 919876543210. */
export function normalizePhone(input) {
  let d = String(input ?? '').replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
  if (d.length === 10) d = `91${d}`;
  return d.length >= 10 ? d : '';
}

/** 919876543210 → +91 98765 43210 */
export function formatPhone(waId) {
  const d = normalizePhone(waId);
  if (d.length === 12 && d.startsWith('91')) return `+91 ${d.slice(2, 7)} ${d.slice(7)}`;
  return d ? `+${d}` : '';
}
