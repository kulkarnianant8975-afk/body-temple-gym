// Everything Meta needs after someone pastes the WhatsApp keys, done through
// the Graph API so nobody has to click through the Meta dashboard:
//   1. check the token (valid, right app, right permissions, expiry)
//   2. read the phone number (name, status, quality)
//   3. find the WhatsApp Business Account that owns it
//   4. register the number for the Cloud API if it is not yet (needs a PIN)
//   5. subscribe our app to that account's messages
//   6. point the app's webhook at this server (Meta calls GET /webhook to check)
//   7. create the owner-alert template, so alerts reach the owner any time
// Each step reports ok / warn / fail with a plain-English reason.

export const ALERT_TEMPLATE = 'lead_desk_alert';
const ALERT_BODY = 'New update from your WhatsApp lead desk: {{1}}. Open the lead desk to see the chat.';

/** "(#100) Invalid parameter" → plain text plus Meta's own details, for the Setup page. */
const metaMessage = (data, status) => {
  const e = data?.error;
  if (!e) return `Meta answered ${status}`;
  return [e.error_user_msg || e.message, e.error_data?.details].filter(Boolean).join(' – ') || `Meta answered ${status}`;
};

export function createGraph({ graphVersion = 'v23.0', fetchImpl = fetch } = {}) {
  const base = `https://graph.facebook.com/${graphVersion}`;
  return async function call(method, pathname, { token, query, json, form } = {}) {
    const url = new URL(`${base}/${pathname}`);
    for (const [k, v] of Object.entries(query ?? {})) url.searchParams.set(k, v);
    const headers = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    let body;
    if (json) { headers['Content-Type'] = 'application/json'; body = JSON.stringify(json); }
    if (form) { headers['Content-Type'] = 'application/x-www-form-urlencoded'; body = new URLSearchParams(form).toString(); }
    try {
      const res = await fetchImpl(url, { method, headers, body, signal: AbortSignal.timeout(30_000) });
      const data = await res.json().catch(() => ({}));
      return { ok: res.ok && !data.error, status: res.status, data, message: res.ok && !data.error ? '' : metaMessage(data, res.status) };
    } catch (err) {
      return { ok: false, status: 0, data: {}, message: `Could not reach Meta (${err.message})` };
    }
  };
}

const dateOf = (unix) => new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(unix * 1000));

/**
 * @param {object} input      token, phoneNumberId, appId, appSecret, wabaId?, pin?
 * @param {object} opts       publicUrl, verifyToken, graphVersion, fetchImpl
 * @returns {{ ok: boolean, steps: Array, info: object }}
 *   ok = the bot can receive and answer messages (steps 1, 2, 5 and 6 passed).
 */
export async function connectWhatsApp(input, { publicUrl = '', verifyToken, graphVersion, fetchImpl } = {}) {
  const call = createGraph({ graphVersion, fetchImpl });
  const steps = [];
  const info = {};
  const step = (key, label, state, detail, fix = '') => { steps.push({ key, label, state, detail, fix }); return state; };
  const { token, phoneNumberId, appId, appSecret } = input;
  const appToken = `${appId}|${appSecret}`;
  const done = () => {
    const passed = (k) => steps.find((s) => s.key === k)?.state !== 'fail' && steps.some((s) => s.key === k);
    return { ok: ['token', 'number', 'subscribe', 'webhook'].every(passed), steps, info };
  };

  // 1. Token
  const dbg = await call('GET', 'debug_token', { query: { input_token: token, access_token: appToken } });
  if (!dbg.ok) {
    step('token', 'Access token', 'fail', `Meta did not accept the App ID / App secret: ${dbg.message}`,
      'Copy the App ID and App secret again from Meta → your app → App settings → Basic.');
    return done();
  }
  const t = dbg.data.data ?? {};
  if (!t.is_valid) {
    step('token', 'Access token', 'fail', `The access token is not valid${t.error?.message ? ` (${t.error.message})` : ''}.`,
      'Create a new token: Meta Business settings → System users → Generate token, with whatsapp_business_messaging and whatsapp_business_management.');
    return done();
  }
  if (t.app_id && String(t.app_id) !== String(appId)) {
    step('token', 'Access token', 'fail', `This token belongs to a different Meta app (App ID ${t.app_id}).`, `Use App ID ${t.app_id}, or make the token for app ${appId}.`);
    return done();
  }
  const scopes = t.scopes ?? [];
  const missing = ['whatsapp_business_messaging', 'whatsapp_business_management'].filter((s) => !scopes.includes(s));
  if (missing.length) {
    step('token', 'Access token', 'fail', `The token is missing permission: ${missing.join(', ')}.`, 'Generate the token again and tick both WhatsApp permissions.');
    return done();
  }
  info.tokenExpires = t.expires_at ? dateOf(t.expires_at) : 'never';
  const wabaIds = new Set((t.granular_scopes ?? []).filter((g) => g.scope?.startsWith('whatsapp_business')).flatMap((g) => g.target_ids ?? []));
  step('token', 'Access token', t.expires_at ? 'warn' : 'ok',
    t.expires_at ? `Works, but it stops working on ${info.tokenExpires}.` : 'Valid, permanent, with both WhatsApp permissions.',
    t.expires_at ? 'Make a permanent token: Meta Business settings → System users → Generate token (expiry: Never).' : '');

  // 2. Phone number
  const num = await call('GET', phoneNumberId, {
    token, query: { fields: 'display_phone_number,verified_name,name_status,quality_rating,platform_type,status,code_verification_status' },
  });
  if (!num.ok) {
    step('number', 'Phone number', 'fail', `Phone number ID ${phoneNumberId} was not found for this token: ${num.message}`,
      'Copy the "Phone number ID" (not the phone number) from Meta → WhatsApp → API Setup.');
    return done();
  }
  Object.assign(info, {
    displayPhone: num.data.display_phone_number, verifiedName: num.data.verified_name, nameStatus: num.data.name_status,
    quality: num.data.quality_rating, platform: num.data.platform_type, status: num.data.status,
  });
  step('number', 'Phone number', 'ok', `${info.displayPhone ?? phoneNumberId}${info.verifiedName ? ` – shown to people as "${info.verifiedName}"` : ''}${info.quality ? ` · quality ${info.quality}` : ''}.`);

  // 3. WhatsApp Business Account
  let wabaId = input.wabaId;
  if (!wabaId) {
    for (const id of wabaIds) {
      const list = await call('GET', `${id}/phone_numbers`, { token, query: { fields: 'id', limit: '100' } });
      if (list.ok && list.data.data?.some((p) => String(p.id) === String(phoneNumberId))) { wabaId = id; break; }
    }
  }
  if (!wabaId) {
    step('account', 'WhatsApp Business Account', 'fail', 'Could not work out which WhatsApp Business Account owns this number.',
      'Enter the WhatsApp Business Account ID (Meta → WhatsApp → API Setup) and connect again.');
  } else {
    info.wabaId = String(wabaId);
    step('account', 'WhatsApp Business Account', 'ok', `Account ${wabaId}.`);
  }

  // 4. Registration for the Cloud API
  if (info.platform === 'CLOUD_API') {
    step('register', 'Number registered', 'ok', 'Registered for the WhatsApp Cloud API.');
  } else if (/^\d{6}$/.test(input.pin ?? '')) {
    const reg = await call('POST', `${phoneNumberId}/register`, { token, json: { messaging_product: 'whatsapp', pin: input.pin } });
    if (reg.ok) { info.platform = 'CLOUD_API'; step('register', 'Number registered', 'ok', 'Registered just now with your PIN.'); }
    else step('register', 'Number registered', 'fail', `Registering failed: ${reg.message}`, 'If the number already has a two-step PIN, enter that PIN. If you forgot it, reset it in WhatsApp Manager → Phone numbers → Two-step verification.');
  } else {
    step('register', 'Number registered', 'fail', 'This number is not registered for the WhatsApp Cloud API yet.',
      'Enter a 6-digit PIN below (or the number\'s existing two-step PIN) and connect again. Keep the PIN safe.');
  }

  // 5. Subscribe our app to the account's messages
  if (info.wabaId) {
    const sub = await call('POST', `${info.wabaId}/subscribed_apps`, { token });
    step('subscribe', 'Messages sent to this app', sub.ok ? 'ok' : 'fail', sub.ok ? 'The app receives this account\'s messages.' : `Subscribing failed: ${sub.message}`,
      sub.ok ? '' : 'Check that the token\'s system user has full control of the WhatsApp account.');
  }

  // 6. Webhook → this server
  const url = `${publicUrl.replace(/\/+$/, '')}/webhook`;
  if (!/^https:\/\//.test(publicUrl) || /\/\/(localhost|127\.|0\.0\.0\.0)/.test(publicUrl)) {
    step('webhook', 'Webhook', 'fail', `Meta can only deliver messages to a public https:// address, and this server is at ${publicUrl || 'an unknown address'}.`,
      'Open this Setup page on the live server address (https://…) and connect again.');
  } else {
    const hook = await call('POST', `${appId}/subscriptions`, {
      form: { object: 'whatsapp_business_account', callback_url: url, verify_token: verifyToken, fields: 'messages', include_values: 'true', access_token: appToken },
    });
    info.webhookUrl = url;
    step('webhook', 'Webhook', hook.ok ? 'ok' : 'fail', hook.ok ? `Meta sends new messages to ${url}.` : `Meta could not set the webhook: ${hook.message}`,
      hook.ok ? '' : `In Meta → your app → WhatsApp → Configuration, set Callback URL to ${url} and Verify token to the one shown on this page, then subscribe to "messages".`);
  }

  // 7. Owner alert template (optional: without it alerts only arrive within 24 h of the owner's last message)
  if (info.wabaId) {
    const found = await call('GET', `${info.wabaId}/message_templates`, { token, query: { name: ALERT_TEMPLATE, fields: 'name,status,language' } });
    let tpl = found.ok ? found.data.data?.find((x) => x.name === ALERT_TEMPLATE) : null;
    if (!tpl && found.ok) {
      const made = await call('POST', `${info.wabaId}/message_templates`, {
        token,
        json: {
          name: ALERT_TEMPLATE, language: 'en', category: 'UTILITY',
          components: [{ type: 'BODY', text: ALERT_BODY, example: { body_text: [['New lead Rahul, wants weight loss, +91 98765 43210']] } }],
        },
      });
      if (made.ok) tpl = { name: ALERT_TEMPLATE, status: made.data.status || 'PENDING', language: 'en' };
      else info.templateError = made.message;
    }
    info.templateStatus = tpl?.status ?? '';
    const s = info.templateStatus;
    step('template', 'Owner alert template', s === 'APPROVED' ? 'ok' : 'warn',
      s === 'APPROVED' ? 'Approved: alerts reach the owner at any time.'
        : s ? `Sent to Meta for approval (${s.toLowerCase()}). Until it is approved, alerts arrive only if the owner messaged this number in the last 24 hours.`
          : `Could not create it: ${info.templateError ?? found.message}. Alerts arrive only if the owner messaged this number in the last 24 hours.`,
      s === 'APPROVED' ? '' : 'Usually approved within minutes. Press "Connect & check" again later to refresh.');
  }
  return done();
}

/** One tiny Gemini call to prove the key and model work. Falls back to the "latest" model alias. */
export async function testGemini({ apiKey, model, fallbackModel, fetchImpl = fetch }) {
  const tryModel = async (m) => {
    try {
      const res = await fetchImpl(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: 'Reply with the single word OK.' }] }] }),
        signal: AbortSignal.timeout(30_000),
      });
      const data = await res.json().catch(() => ({}));
      return { ok: res.ok, status: res.status, message: data?.error?.message ?? '' };
    } catch (err) {
      return { ok: false, status: 0, message: `Could not reach Google (${err.message})` };
    }
  };
  let r = await tryModel(model);
  if (r.ok) return { ok: true, model };
  if (r.status === 429) return { ok: true, model, note: 'The key works but is over its quota right now; replies may fail until the quota resets.' };
  if (r.status === 404 && fallbackModel && fallbackModel !== model) {
    const f = await tryModel(fallbackModel);
    if (f.ok) return { ok: true, model: fallbackModel, note: `"${model}" is not available for this key; using "${fallbackModel}".` };
    r = f;
  }
  const why = r.status === 400 || r.status === 403 ? 'Google did not accept this key' : r.status === 429 ? 'This key is over its quota right now' : 'Gemini did not answer';
  return { ok: false, model, error: `${why}${r.message ? `: ${r.message}` : ''}` };
}
