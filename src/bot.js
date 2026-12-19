import { config } from './config.js';
import { brochureInfo } from './brochure.js';
import { withoutPlaceholders } from './gym.js';
import { log } from './log.js';
import { formatPhone, normalizePhone } from './phone.js';
import { statusOf } from './leads/columns.js';

const STAGE_ORDER = ['new', 'engaged', 'interested', 'trial_booked', 'joined'];
const STAGES = [...STAGE_ORDER, 'not_interested'];
const INLINE_MIME = /^(audio\/(ogg|mpeg|mp4|aac|amr|wav|webm)|image\/(jpeg|png|webp|heic))$/;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const now = () => new Date().toISOString();

/**
 * One incoming WhatsApp message (or a quick burst of them) becomes:
 * Gemini reply → brochure PDF (first time) → lead row saved → owner alerted.
 */
// A lead trying to bring the price down. The AI usually spots this, but a small model
// misses some ("Can you make 2000?"), so these always hand the lead to the team.
const LOWER_PRICE = [
  /\b(discount|concession|reduce|reduction|cheaper|negotiat\w*|budget)\b/i,
  /\b(lower|less|kam|kami|kmi)\s*(the\s*)?(price|fee|fees|rate|amount|kar\w*|kr\w*|ho)\b/i,
  /\b(it'?s|its|too|very|bahut|khup|jast|jyada|zyada)\s*(high|costly|expensive|mahag\w*|mehng\w*|mahang\w*)\b/i,
  /\b(mahag|mehnga|mahanga|mahaga)\w*\b/i,
  /(कमी|कम\s*कर|डिस्काउंट|सवलत|महाग|महंग|ज्यादा\s*है|जास्त\s*आहे)/,
  /\b(make|kar\w*|kr\w*|do|de|dya|deta|chal\w*|possible|ok)\b[^\d\n]{0,20}₹?\s*\d{3,5}\b/i,
  /\b\d{3,5}\s*(rs|rupees|₹|\/-)?\s*(me|mein|madhe|la|for|ko)?\s*(do|de|dya|kar\w*|kr\w*|chal\w*|possible|ok|final)\b/i,
  /^\s*₹?\s*\d{3,5}\s*(rs|rupees|₹|\/-)?\s*\??\s*$/i,
];
export const asksLowerPrice = (text) => LOWER_PRICE.some((re) => re.test(String(text ?? '')));

export function createBot({ store, wa, ai, leads, gym }) {
  const pending = new Map(); // phone → { timer, msgs, profileName } – waiting for the burst to end
  const queues = new Map(); // phone → promise – one conversation is handled in order

  const isOwner = (phone) => config.owner.numbers.includes(phone);

  function run(phone, task) {
    const p = (queues.get(phone) ?? Promise.resolve())
      .then(task)
      .catch((err) => log.error(`Handling ${phone} failed: ${err.stack ?? err.message}`))
      .finally(() => { if (queues.get(phone) === p) queues.delete(phone); });
    queues.set(phone, p);
    return p;
  }

  function enqueue(phone, msg, profileName) {
    const p = pending.get(phone) ?? { msgs: [], profileName };
    p.msgs.push(msg);
    if (profileName) p.profileName = profileName;
    clearTimeout(p.timer);
    p.timer = setTimeout(() => {
      pending.delete(phone);
      run(phone, () => handle(phone, p.msgs, p.profileName));
    }, config.replyDelayMs);
    pending.set(phone, p);
  }

  async function onWebhook(body) {
    if (body?.object !== 'whatsapp_business_account') return;
    let touched = false;
    for (const entry of body.entry ?? []) {
      for (const change of entry.changes ?? []) {
        if (change.field !== 'messages') continue;
        const v = change.value ?? {};
        const ours = config.whatsapp.phoneNumberId;
        if (ours && v.metadata?.phone_number_id && v.metadata.phone_number_id !== ours) continue;

        for (const s of v.statuses ?? []) {
          const why = (s.errors ?? []).map((e) => `${e.code} ${e.title}`).join('; ');
          if (s.status === 'failed') log.warn(`Delivery to ${s.recipient_id} failed: ${why}`);
          if (applyStatus(s, why)) touched = true;
        }
        for (const msg of v.messages ?? []) {
          if (!msg.id || store.seen(msg.id)) continue;
          touched = true;
          const phone = normalizePhone(msg.from);
          if (!phone || ['reaction', 'system', 'ephemeral'].includes(msg.type)) continue;
          const profileName = (v.contacts ?? []).find((c) => c.wa_id === msg.from)?.profile?.name ?? '';
          const text = msg.type === 'text' ? (msg.text?.body ?? '').trim() : '';
          if (isOwner(phone) && text.startsWith('#')) {
            run(phone, () => ownerCommand(phone, text));
            continue;
          }
          enqueue(phone, msg, profileName);
        }
      }
    }
    if (touched) store.save();
  }

  /** A message as transcript text, plus the media bytes Gemini can listen to or look at. */
  async function describe(m) {
    const fetchMedia = async (id) => {
      try {
        const media = id ? await wa.downloadMedia(id) : null;
        return media && INLINE_MIME.test(media.mimeType) ? media : null;
      } catch (err) {
        log.warn(`Could not download ${m.type}: ${err.message}`);
        return null;
      }
    };
    switch (m.type) {
      case 'text': return { text: (m.text?.body ?? '').slice(0, 2000) };
      case 'interactive': return { text: m.interactive?.button_reply?.title ?? m.interactive?.list_reply?.title ?? '[Tapped a button]' };
      case 'button': return { text: m.button?.text ?? '[Tapped a button]' };
      case 'audio': return { text: '[Voice note]', media: await fetchMedia(m.audio?.id) };
      case 'image': return { text: `[Photo]${m.image?.caption ? ` ${m.image.caption}` : ''}`, media: await fetchMedia(m.image?.id) };
      case 'video': return { text: `[Video]${m.video?.caption ? ` ${m.video.caption}` : ''}` };
      case 'document': return { text: `[Document: ${m.document?.filename ?? 'file'}]` };
      case 'sticker': return { text: '[Sticker]' };
      case 'location': return { text: `[Shared location: ${[m.location?.name, m.location?.address].filter(Boolean).join(', ') || `${m.location?.latitude},${m.location?.longitude}`}]` };
      case 'contacts': return { text: '[Shared a contact]' };
      default: return { text: `[${m.type} message]` };
    }
  }

  function applyLead(conv, r) {
    const l = conv.lead;
    const set = (key, val) => { if (typeof val === 'string' && val.trim()) l[key] = val.trim().slice(0, 200); };
    set('name', r.name);
    set('goal', r.goal);
    set('preferredTime', r.preferred_time);
    set('planInterest', r.plan_interest);
    set('visitDateTime', r.visit_datetime);
    set('language', r.language);
    set('summary', r.summary);
    if (r.needs_followup) l.needsFollowup = true;
    // Stages only move forward, except to "not interested".
    if (r.stage === 'not_interested' || STAGE_ORDER.indexOf(r.stage) > STAGE_ORDER.indexOf(l.stage)) l.stage = r.stage;
  }

  /** Sends, and records the message in the transcript either way. */
  async function send(conv, transcript, doSend) {
    try {
      const res = await doSend();
      store.addMessage(conv, 'bot', transcript, sentMeta(res));
      return true;
    } catch (err) {
      log.error(`Send to ${conv.phone} failed: ${err.message}`);
      store.addMessage(conv, 'bot', transcript, { failed: err.message });
      return false;
    }
  }

  async function alertOwner(kinds, conv, reason = '') {
    const wanted = kinds.filter((k) => config.owner.alerts.has(k));
    if (!wanted.length || !config.owner.numbers.length) return;
    const l = conv.lead;
    const title = wanted.includes('handover') ? '🙋 Lead needs a call'
      : wanted.includes('trial') ? '📅 Trial / visit booked' : '🔔 New WhatsApp lead';
    const lines = [
      `${title}${wanted.includes('new') && wanted.length > 1 ? ' (new lead)' : ''}`,
      `Name: ${l.name || conv.profileName || 'not given yet'}`,
      `Phone: ${formatPhone(conv.phone)}`,
      l.goal && `Goal: ${l.goal}`,
      l.planInterest && `Plan: ${l.planInterest}`,
      l.preferredTime && `Time: ${l.preferredTime}`,
      l.visitDateTime && `Visit: ${l.visitDateTime}`,
      `Source: ${conv.source}${conv.adHeadline ? ` – ${conv.adHeadline}` : ''}`,
      reason && `Reason: ${reason}`,
      `Chat: https://wa.me/${conv.phone}`,
    ].filter(Boolean);
    for (const owner of config.owner.numbers) {
      if (owner === conv.phone) continue; // testing from the owner's own phone
      try {
        if (config.owner.alertTemplate) {
          try {
            await wa.sendTemplate(owner, config.owner.alertTemplate, config.owner.alertTemplateLang, [lines.join(' | ')]);
            continue;
          } catch (err) {
            // Template not approved yet (or deleted): a plain message still works
            // when the owner has written to the number in the last 24 hours.
            log.warn(`Owner alert template "${config.owner.alertTemplate}" failed (${err.message}); trying a plain message`);
          }
        }
        await wa.sendText(owner, lines.join('\n'));
      } catch (err) {
        log.warn(`Owner alert to ${owner} failed: ${err.message}${err.outsideWindow
          ? ' – the owner has not messaged the bot in 24 h, and the alert template is not approved yet (see Setup page).' : ''}`);
      }
    }
  }

  /** The welcome message from Gym details, with {greeting} → Good morning/afternoon/evening (gym's time). */
  function welcomeText() {
    const t = String(withoutPlaceholders(gym).welcomeMessage ?? '').trim();
    if (!t) return '';
    const h = Number(new Intl.DateTimeFormat('en-GB', { timeZone: config.timezone, hour: 'numeric', hourCycle: 'h23' }).format(new Date()));
    return t.replaceAll('{greeting}', h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening');
  }

  /** WhatsApp's message id, kept so the chat can show sent / delivered / read ticks. */
  const sentMeta = (res) => {
    const wamid = res?.messages?.[0]?.id;
    return wamid ? { wamid, status: 'sent' } : {};
  };

  // Meta reports each message we sent: sent → delivered → read (or failed).
  const STATUS_RANK = { sent: 1, delivered: 2, read: 3 };
  function applyStatus(s, why) {
    const conv = store.get(normalizePhone(s.recipient_id));
    const m = conv && s.id ? conv.messages.findLast((x) => x.wamid === s.id) : null;
    if (!m) return false;
    if (s.status === 'failed') {
      m.status = 'failed';
      m.failed = why || 'WhatsApp could not deliver it';
      return true;
    }
    if ((STATUS_RANK[s.status] ?? 0) <= (STATUS_RANK[m.status] ?? 0)) return false;
    m.status = s.status;
    return true;
  }

  /** Gym details → "When the team takes over": sent once when a lead is handed to staff. */
  function handoverMessage() {
    return String(withoutPlaceholders(gym).handoverMessage ?? '').trim();
  }

  async function sendBrochure(conv, phone) {
    const brochure = brochureInfo();
    if (!brochure.ready) {
      log.warn(`No brochure to send (${brochure.reason}); lead ${conv.leadId} did not get one. Upload it on the Setup page.`);
      return false;
    }
    const ok = await send(conv, '[Brochure PDF sent]', () => wa.sendDocument(phone, {
      file: brochure.file, filename: config.brochure.filename, caption: config.brochure.caption,
    }));
    if (ok) conv.brochureSentAt = now();
    return ok;
  }

  function fallbackReply(conv) {
    const lastBot = [...conv.messages].reverse().find((m) => m.role === 'bot');
    const text = `Thanks for messaging ${withoutPlaceholders(gym).name || 'us'}! 🙏 Our team will get back to you shortly.`;
    return {
      reply: lastBot?.text === text ? '' : text, // don't repeat it on every message
      stage: conv.lead.stage, send_brochure: false, handover: false, opt_out: false, needs_followup: true,
      summary: '', aiFailed: true,
    };
  }

  async function handle(phone, msgs, profileName) {
    let conv = store.get(phone);
    const isNew = !conv;
    if (!conv) conv = store.create(phone, { profileName });
    else if (profileName) conv.profileName = profileName;

    const referral = msgs.find((m) => m.referral)?.referral;
    if (referral) {
      conv.source = referral.source_type === 'ad' ? 'Meta Ad (Click-to-WhatsApp)' : `Meta ${referral.source_type ?? 'post'}`;
      conv.adHeadline = (referral.headline || referral.body || referral.source_id || '').slice(0, 120);
      conv.adSourceUrl = referral.source_url ?? '';
    }

    wa.markReadAndTyping(msgs.at(-1).id);

    const parts = [];
    const entries = [];
    for (const m of msgs) {
      const { text, media } = await describe(m);
      entries.push(store.addMessage(conv, 'user', text, { type: m.type }));
      if (media) {
        parts.push({ text: m.type === 'audio' ? '(The person sent this voice note:)' : `(The person sent this photo${m.image?.caption ? ` with caption "${m.image.caption}"` : ''}:)` });
        parts.push({ inline_data: { mime_type: media.mimeType, data: media.data.toString('base64') } });
      } else {
        parts.push({ text });
      }
    }
    conv.lastUserAt = now();
    conv.optedOut = false; // they wrote to us again

    const finish = () => { leads.changed(conv); store.save(); };

    if (conv.paused) {
      // HANDOVER_HOURS=0: stay quiet until the team presses Resume.
      if (!config.handoverHours || Date.now() < Date.parse(conv.pausedAt) + config.handoverHours * 3600_000) return finish();
      conv.paused = false;
      conv.pauseReason = '';
    }

    const hour = Math.floor(Date.now() / 3600_000);
    if (conv.rate.hour !== hour) conv.rate = { hour, count: 0 };
    conv.rate.count += msgs.length;
    if (conv.rate.count > config.maxMessagesPerHour) {
      log.warn(`${conv.leadId} sent more than ${config.maxMessagesPerHour} messages this hour; not replying`);
      return finish();
    }

    // The gym's own welcome message answers the first message, then the brochure
    // follows. No AI is needed for this; later messages go to the AI as usual.
    const welcome = !conv.welcomedAt && welcomeText();
    if (welcome) {
      conv.welcomedAt = now();
      await send(conv, welcome, () => wa.sendText(phone, welcome));
      if (!conv.brochureSentAt) await sendBrochure(conv, phone);
      finish();
      if (isNew) await alertOwner(['new'], conv, '');
      return;
    }

    const prevStage = conv.lead.stage;
    const history = conv.messages.slice(0, -entries.length).filter((m) => !m.failed);
    let r;
    try {
      r = await ai.respond({ conv, history, parts });
    } catch (err) {
      log.error(`Gemini failed for ${conv.leadId}: ${err.message}`);
      r = fallbackReply(conv);
    }

    if (r.voice_or_image_text) {
      const e = entries.find((x) => x.type === 'audio' || x.type === 'image');
      if (e) e.text = `${e.text} ${r.voice_or_image_text}`.trim().slice(0, 2000);
    }
    if (!r.handover && !r.opt_out && !r.aiFailed && entries.some((e) => asksLowerPrice(e.text))) {
      r.handover = true;
      r.handover_reason = 'Asked for a lower price / discount';
      if (['new', 'engaged'].includes(r.stage)) r.stage = 'interested';
    }
    applyLead(conv, r);

    // Handing over to the team (discount, lower price, a call, a person): the gym's own
    // fixed message with phone numbers and address goes out instead, then the bot is quiet.
    const handoverText = r.handover && !r.opt_out ? handoverMessage() : '';
    const replyText = handoverText || r.reply?.trim();
    if (replyText) await send(conv, replyText, () => wa.sendText(phone, replyText));

    const recentlySent = conv.brochureSentAt && Date.now() - Date.parse(conv.brochureSentAt) < 10 * 60_000;
    const brochureDue = !r.opt_out && !r.aiFailed && !recentlySent
      && ((config.brochure.trigger === 'first_message' && !conv.brochureSentAt) || r.send_brochure);
    if (brochureDue && !r.handover) await sendBrochure(conv, phone);

    const alerts = [];
    if (isNew) alerts.push('new');
    if (r.opt_out) {
      conv.optedOut = true;
      conv.lead.stage = 'not_interested';
    }
    if (r.handover) {
      conv.paused = true;
      conv.pausedAt = now();
      conv.pauseReason = (r.handover_reason || 'Asked to talk to a person').slice(0, 200);
      alerts.push('handover');
    }
    if (r.aiFailed && !alerts.includes('handover')) alerts.push('handover');
    if (conv.lead.stage === 'trial_booked' && prevStage !== 'trial_booked') alerts.push('trial');
    finish();
    if (alerts.length) await alertOwner(alerts, conv, r.aiFailed ? 'The bot could not reply (Gemini error) – please answer them' : conv.pauseReason);
  }

  async function ownerCommand(phone, text) {
    const [cmd, arg] = text.slice(1).trim().split(/\s+/, 2);
    const target = arg && store.get(normalizePhone(arg));
    let reply;
    switch ((cmd ?? '').toLowerCase()) {
      case 'pause':
      case 'resume': {
        const pause = cmd.toLowerCase() === 'pause';
        if (target) {
          setPaused(target.phone, pause, 'Paused by owner');
          reply = `${target.leadId} ${formatPhone(target.phone)}: bot ${pause ? 'paused' : 'resumed'}.`;
        } else {
          reply = `No lead with number ${arg ?? '(none given)'}.`;
        }
        break;
      }
      case 'lead':
        reply = target
          ? `${target.leadId} ${target.lead.name || target.profileName}\n${formatPhone(target.phone)}\nStatus: ${statusOf(target)}\nGoal: ${target.lead.goal || '-'}\nPlan: ${target.lead.planInterest || '-'}\nVisit: ${target.lead.visitDateTime || '-'}\nNotes: ${target.lead.summary || '-'}`
          : `No lead with number ${arg ?? '(none given)'}.`;
        break;
      case 'today': {
        const day = (iso) => new Intl.DateTimeFormat('en-CA', { timeZone: config.timezone }).format(new Date(iso));
        const today = day(new Date().toISOString());
        const all = store.all();
        const fresh = all.filter((c) => day(c.createdAt) === today);
        reply = [
          `📊 Today: ${fresh.length} new lead(s)`,
          `Trials/visits booked: ${all.filter((c) => c.lead.stage === 'trial_booked' && day(c.updatedAt) === today).length}`,
          `Waiting for a call: ${all.filter((c) => c.paused).length}`,
          ...fresh.slice(-10).map((c) => `• ${c.lead.name || c.profileName || '?'} ${formatPhone(c.phone)} – ${statusOf(c)}`),
        ].join('\n');
        break;
      }
      default:
        reply = 'Commands:\n#today – today\'s leads\n#lead 98765xxxxx – one lead\n#pause 98765xxxxx – stop the bot for a lead\n#resume 98765xxxxx – bot replies again';
    }
    try {
      await wa.sendText(phone, reply);
    } catch (err) {
      log.error(`Owner reply failed: ${err.message}`);
    }
  }

  function setPaused(phone, paused, reason = '') {
    const conv = store.get(phone);
    if (!conv) return null;
    conv.paused = paused;
    conv.pausedAt = paused ? now() : null;
    conv.pauseReason = paused ? reason : '';
    if (!paused) conv.lead.needsFollowup = false;
    leads.changed(conv);
    store.save();
    return conv;
  }

  /** Status, follow-up flag and notes set by the team on the admin page. */
  function updateLead(phone, { stage, needsFollowup, staffNotes }) {
    const conv = store.get(phone);
    if (!conv) return null;
    if (stage && STAGES.includes(stage)) {
      conv.lead.stage = stage;
      if (stage !== 'not_interested') conv.optedOut = false;
    }
    if (typeof needsFollowup === 'boolean') conv.lead.needsFollowup = needsFollowup;
    if (typeof staffNotes === 'string') conv.staffNotes = staffNotes;
    conv.updatedAt = now();
    leads.changed(conv);
    store.save();
    return conv;
  }

  /** A team member replying from the admin page. The bot steps back for that chat. */
  async function staffReply(phone, text) {
    const conv = store.get(phone);
    if (!conv) throw new Error('Unknown lead');
    let error;
    await run(phone, async () => {
      let res;
      try {
        res = await wa.sendText(phone, text);
      } catch (err) {
        error = err;
        return;
      }
      store.addMessage(conv, 'staff', text, sentMeta(res));
      if (!conv.paused) setPaused(phone, true, 'Team member is chatting');
      else { leads.changed(conv); store.save(); }
    });
    if (error) throw error;
  }

  /** Resolves once every queued message has been handled (tests, shutdown). */
  async function idle() {
    while (pending.size || queues.size) await sleep(20);
  }

  return { onWebhook, setPaused, staffReply, updateLead, idle };
}
