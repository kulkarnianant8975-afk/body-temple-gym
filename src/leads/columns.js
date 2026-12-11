import { config } from '../config.js';
import { formatPhone } from '../phone.js';

export const STAGE_LABELS = {
  new: 'New',
  engaged: 'Contacted',
  interested: 'Interested',
  trial_booked: 'Trial / visit booked',
  joined: 'Joined',
  not_interested: 'Not interested',
};

const fmt = (iso, opts) => (iso ? new Intl.DateTimeFormat('en-IN', { timeZone: config.timezone, ...opts }).format(new Date(iso)) : '');
const date = (iso) => fmt(iso, { day: '2-digit', month: '2-digit', year: 'numeric' });
const time = (iso) => fmt(iso, { hour: '2-digit', minute: '2-digit', hour12: true });

export function statusOf(c) {
  if (c.lead.stage === 'joined') return STAGE_LABELS.joined;
  if (c.optedOut) return 'Not interested';
  if (c.paused) return 'Needs call (handed to staff)';
  return STAGE_LABELS[c.lead.stage] ?? c.lead.stage;
}

const lastUserText = (c) => [...c.messages].reverse().find((m) => m.role === 'user')?.text ?? '';

/**
 * The lead sheet's columns, in order. To match an existing CRM sheet, rename,
 * reorder or drop entries here; Excel and Google Sheets both follow this list.
 * Lead ID must stay first: Google Sheets rows are matched on it.
 */
export const COLUMNS = [
  ['Lead ID', (c) => c.leadId],
  ['Date', (c) => date(c.createdAt)],
  ['Time', (c) => time(c.createdAt)],
  ['Name', (c) => c.lead.name || c.profileName],
  ['WhatsApp Name', (c) => c.profileName],
  ['Phone', (c) => formatPhone(c.phone)],
  ['Goal', (c) => c.lead.goal],
  ['Plan Interest', (c) => c.lead.planInterest],
  ['Preferred Time', (c) => c.lead.preferredTime],
  ['Visit / Trial', (c) => c.lead.visitDateTime],
  ['Language', (c) => c.lead.language],
  ['Source', (c) => c.source],
  ['Ad / Campaign', (c) => c.adHeadline],
  ['Status', statusOf],
  ['Brochure Sent', (c) => (c.brochureSentAt ? 'Yes' : 'No')],
  ['Follow-up Needed', (c) => (c.paused || c.lead.needsFollowup ? 'Yes' : '')],
  ['Notes', (c) => [c.lead.summary, c.pauseReason && `Handover: ${c.pauseReason}`].filter(Boolean).join(' | ')],
  ['Team Notes', (c) => c.staffNotes ?? ''],
  ['Last Message', (c) => lastUserText(c).slice(0, 250)],
  ['Messages', (c) => c.messages.length],
  ['Last Updated', (c) => `${date(c.updatedAt)} ${time(c.updatedAt)}`],
];

export const HEADERS = COLUMNS.map(([h]) => h);
export const rowOf = (c) => COLUMNS.map(([, f]) => f(c) ?? '');
