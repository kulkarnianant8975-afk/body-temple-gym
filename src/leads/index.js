import { log } from '../log.js';
import { statusOf } from './columns.js';
import { writeExcel } from './excel.js';
import { createSheetSync } from './gsheet.js';
import { formatPhone } from '../phone.js';

/**
 * Sends lead changes to every configured destination:
 *  - data/leads.xlsx on the server (always rebuilt from the store),
 *  - a Google Sheet, one row per lead,
 *  - an optional CRM webhook (JSON POST).
 * A destination that fails is retried every minute; the chat never waits on it.
 */
export function createLeadSync({ store, config }) {
  const opts = config.leads;
  const sheet = opts.sheetId && opts.serviceAccountFile
    ? createSheetSync({ sheetId: opts.sheetId, tab: opts.sheetTab, keyFile: opts.serviceAccountFile })
    : null;
  const dirty = new Map(); // phone → change counter
  let excelTimer = null;
  let flushing = null;

  async function postToCrm(conv) {
    const created = !conv.crmSentAt;
    const res = await fetch(opts.crmWebhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(opts.crmWebhookSecret ? { 'X-Webhook-Secret': opts.crmWebhookSecret } : {}) },
      body: JSON.stringify({
        event: created ? 'lead.created' : 'lead.updated',
        gym: 'Body Temple Gym',
        lead: {
          id: conv.leadId,
          name: conv.lead.name || conv.profileName,
          phone: `+${conv.phone}`,
          phoneDisplay: formatPhone(conv.phone),
          goal: conv.lead.goal,
          planInterest: conv.lead.planInterest,
          preferredTime: conv.lead.preferredTime,
          visit: conv.lead.visitDateTime,
          language: conv.lead.language,
          source: conv.source,
          adHeadline: conv.adHeadline,
          status: statusOf(conv),
          notes: conv.lead.summary,
          brochureSent: Boolean(conv.brochureSentAt),
          createdAt: conv.createdAt,
          updatedAt: conv.updatedAt,
        },
      }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) throw new Error(`CRM webhook ${res.status}`);
    conv.crmSentAt = new Date().toISOString();
  }

  let excelChain = Promise.resolve();
  function flushExcel() {
    if (!opts.excel) return excelChain;
    // One write at a time; each rebuilds the file from the latest data.
    excelChain = excelChain.then(() => writeExcel(opts.excelFile, store.all())).catch((err) => {
      log.error(`Excel write failed: ${err.message}`);
    });
    return excelChain;
  }

  async function flush() {
    if (flushing) return flushing;
    const batch = [...dirty];
    flushing = (async () => {
      for (const [phone, version] of batch) {
        const conv = store.get(phone);
        if (!conv) { dirty.delete(phone); continue; }
        try {
          if (sheet) await sheet.upsert(conv);
          if (opts.crmWebhookUrl) await postToCrm(conv);
          // Changed again while we were sending? Keep it queued.
          if (dirty.get(phone) === version) dirty.delete(phone);
        } catch (err) {
          log.error(`Lead sync for ${conv.leadId} failed (will retry): ${err.message}`);
        }
      }
      store.save();
    })().finally(() => {
      flushing = null;
      // Leads that changed while this pass ran go out now, not at the next retry.
      if ([...dirty].some(([p, v]) => !batch.some(([bp, bv]) => bp === p && bv === v))) flush();
    });
    return flushing;
  }

  const retryTimer = setInterval(() => { if (dirty.size) flush(); }, 60_000);
  retryTimer.unref();

  return {
    /** Call after any change to a lead. */
    changed(conv) {
      clearTimeout(excelTimer);
      excelTimer = setTimeout(flushExcel, 1000);
      if (sheet || opts.crmWebhookUrl) {
        dirty.set(conv.phone, (dirty.get(conv.phone) ?? 0) + 1);
        flush();
      }
    },
    async flushAll() {
      clearTimeout(excelTimer);
      await flushExcel();
      await flush();
    },
    stop() { clearInterval(retryTimer); clearTimeout(excelTimer); },
    destinations: [opts.excel && 'Excel file', sheet && 'Google Sheet', opts.crmWebhookUrl && 'CRM webhook'].filter(Boolean),
  };
}
