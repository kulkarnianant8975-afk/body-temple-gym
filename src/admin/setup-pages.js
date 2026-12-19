// Admin pages for getting the bot live without touching the server:
//   /admin/setup  connect WhatsApp, Gemini key, brochure, owner alerts
//   /admin/gym    the gym details the bot answers from
import express from 'express';
import { config } from '../config.js';
import { formatPhone } from '../phone.js';
import { loadSettings, saveSettings, parseNumbers, mask } from '../settings.js';
import { setupChecks } from '../setup.js';
import { connectWhatsApp, testGemini, ALERT_TEMPLATE } from '../meta-connect.js';
import { brochureInfo, isPdf, saveUploadedBrochure } from '../brochure.js';
import { withoutPlaceholders, stripTodo } from '../gym.js';
import { saveGym } from '../gym-store.js';
import { log } from '../log.js';
import { sameOrigin, setupPinOn } from './auth.js';
import { esc, icon, fmtDateTime } from './ui.js';

const TOASTS = {
  connected: 'WhatsApp checked – see the steps below',
  gemini: 'Gemini key checked',
  owner: 'Owner numbers saved',
  brochure: 'Brochure uploaded',
  gym: 'Gym details saved – the bot uses them from now on',
};

const STATE_ICON = { ok: 'check', warn: 'alert', fail: 'x' };

/** Where the server is reachable from Meta: PUBLIC_URL, else the address in the browser. */
const publicUrlOf = (req) => config.publicUrl || `${req.protocol}://${req.get('host')}`;

export function mountSetupPages(r, { gym, page, fetchImpl = fetch }) {
  // ─── Setup page ─────────────────────────────────────────────────────────
  r.get('/setup', (req, res) => {
    const s = loadSettings();
    const setup = setupChecks(gym);
    const byKey = Object.fromEntries(setup.checks.map((c) => [c.key, c]));
    const w = config.whatsapp;
    const lc = s.lastConnect;
    const url = publicUrlOf(req);
    const webhookUrl = `${url}/webhook`;
    const brochure = brochureInfo();
    const botNumber = lc?.info?.displayPhone ? String(lc.info.displayPhone).replace(/\D/g, '') : '';
    const error = req.query.err ? String(req.query.err).slice(0, 300) : '';

    const head = (n, c, title, extra = '') => `
      <div class="step-h"><span class="step-n">${c.ok ? icon('check') : n}</span>
        <div><h2>${title}</h2><p>${esc(c.detail)}</p></div>
        <span class="tag">${c.ok ? '<span class="pill good"><i></i>Done</span>' : c.required ? '<span class="pill critical"><i></i>Needed</span>' : '<span class="pill muted"><i></i>Optional</span>'}</span>${extra}
      </div>`;
    const stepCls = (c) => `card step ${c.ok ? 'done' : 'todo'}${c.required ? ' req' : ''}`;
    const field = (name, label, { type = 'text', value = '', placeholder = '', help = '', wide = false, attrs = '' } = {}) => `
      <div${wide ? ' class="wide"' : ''}><label class="f" for="f-${name}">${label}</label>
        <input class="fi" id="f-${name}" name="${name}" type="${type}" value="${esc(value)}" placeholder="${esc(placeholder)}" autocomplete="off" spellcheck="false" ${attrs}>
        ${help ? `<span class="help">${help}</span>` : ''}</div>`;

    const results = lc ? `
      <p class="help" style="margin:0 0 8px">Last checked ${esc(fmtDateTime(lc.at))}</p>
      <ul class="res">${lc.steps.map((st) => `<li class="${st.state}">${icon(STATE_ICON[st.state] ?? 'alert')}<div><b>${esc(st.label)}</b> – ${esc(st.detail)}</div>${st.fix ? `<div class="fix">${esc(st.fix)}</div>` : ''}</li>`).join('')}</ul>` : '';
    const connectedInfo = lc?.info?.displayPhone ? `
      <dl class="kv">
        <dt>Number</dt><dd>${esc(lc.info.displayPhone)}${lc.info.verifiedName ? ` · ${esc(lc.info.verifiedName)}` : ''}</dd>
        <dt>Token expires</dt><dd>${esc(lc.info.tokenExpires ?? '')}</dd>
        ${lc.info.wabaId ? `<dt>Business account</dt><dd>${esc(lc.info.wabaId)}</dd>` : ''}
      </dl>` : '';

    const g = byKey.gemini;
    const lg = s.lastGemini;
    const ownerText = config.owner.numbers.map(formatPhone).join('\n');

    res.send(page({
      title: 'Setup', active: 'setup', toast: TOASTS[req.query.ok],
      body: `
      <div data-no-refresh></div>
      <div class="ph"><div><h1>Setup</h1><p>Everything the bot needs to answer leads. Keys are kept on the server and are never shown again.</p></div>${setupPinOn() ? `<form method="post" action="/admin/setup-lock"><button class="btn">${icon('key')}Lock setup</button></form>` : ''}</div>
      ${error ? `<div class="note bad" role="alert">${icon('alert')}<span>${esc(error)}</span></div>` : ''}

      <div class="card hero${setup.live ? ' ok' : ''}">
        <span class="big">${icon(setup.live ? 'check' : 'settings')}</span>
        <div><h2>${setup.live ? 'The bot is live' : setup.left ? `${setup.left} step${setup.left === 1 ? '' : 's'} left before the bot answers leads` : 'Test mode'}</h2>
          <p>${setup.live ? 'New WhatsApp messages get an answer, the brochure and a row in the lead sheet.' : 'Finish the red steps. Each one is checked the moment you save it.'}</p></div>
        <div class="prog">${setup.checks.map((c) => `<span class="${c.ok ? 'ok' : c.required ? 'need' : ''}">${icon(c.ok ? 'check' : c.required ? 'alert' : 'spark')}${esc(c.label)}</span>`).join('')}</div>
      </div>

      <section class="${stepCls(byKey.whatsapp)}" id="whatsapp">
        ${head(1, byKey.whatsapp, 'Connect WhatsApp')}
        <div class="step-b">
          ${connectedInfo}${results}
          <form method="post" action="/admin/setup/whatsapp" data-busy="Connecting…">
            <div class="fgrid">
              ${field('token', 'Access token', { type: 'password', placeholder: mask(w.token) || 'EAAG…', help: 'A permanent System User token is best.', wide: true })}
              ${field('phoneNumberId', 'Phone number ID', { value: w.phoneNumberId, placeholder: 'e.g. 123456789012345', help: 'The ID from API Setup, not the phone number.', attrs: 'inputmode="numeric"' })}
              ${field('appId', 'App ID', { value: w.appId, placeholder: 'e.g. 1234567890', attrs: 'inputmode="numeric"' })}
              ${field('appSecret', 'App secret', { type: 'password', placeholder: mask(w.appSecret) || 'From App settings → Basic' })}
              ${field('wabaId', 'WhatsApp Business Account ID', { value: w.wabaId, placeholder: 'Found automatically', help: 'Only needed if the check asks for it.', attrs: 'inputmode="numeric"' })}
              ${field('pin', 'WhatsApp two-step PIN', { placeholder: '6 digits', help: 'WhatsApp\'s own registration PIN – not the Setup PIN. Only if the check says the number is not registered.', attrs: 'inputmode="numeric" maxlength="6" pattern="[0-9]{6}"' })}
            </div>
            <p class="help" style="margin:-4px 0 12px">Leave a saved field empty to keep it.</p>
            <button class="btn dark">${icon('key')}Connect &amp; check</button>
          </form>
          <details class="how"><summary>Where do I find these?</summary><ol>
            <li>Go to <b>developers.facebook.com</b> → My Apps → your app (type Business) → add the <b>WhatsApp</b> product.</li>
            <li><b>App ID</b> and <b>App secret</b>: App settings → Basic.</li>
            <li><b>Phone number ID</b>: WhatsApp → API Setup, after adding the gym's number. The number must not be in use on the WhatsApp app.</li>
            <li><b>Access token</b>: business.facebook.com → Settings → System users → Add (Admin) → Assign assets: the app and the WhatsApp account (full control) → Generate token, expiry <b>Never</b>, with <i>whatsapp_business_messaging</i> and <i>whatsapp_business_management</i>.</li>
            <li>Add a payment card in WhatsApp Manager so owner alerts can be sent.</li>
          </ol></details>
          <details class="how"><summary>Set the webhook by hand instead</summary>
            <p class="help" style="margin:10px 0 6px">Meta → your app → WhatsApp → Configuration → Edit, paste these, then subscribe to <b>messages</b>.</p>
            <label class="f">Callback URL</label><div class="copy"><code>${esc(webhookUrl)}</code><button type="button" class="btn" data-copy="${esc(webhookUrl)}">${icon('copy')}Copy</button></div>
            <label class="f" style="margin-top:10px">Verify token</label><div class="copy"><code>${esc(w.verifyToken)}</code><button type="button" class="btn" data-copy="${esc(w.verifyToken)}">${icon('copy')}Copy</button></div>
          </details>
        </div>
      </section>

      <section class="${stepCls(g)}" id="gemini">
        ${head(2, g, 'Gemini AI key')}
        <div class="step-b">
          ${lg ? `<div class="note ${lg.ok ? (lg.note ? 'warn' : 'good') : 'bad'}">${icon(lg.ok ? 'check' : 'alert')}<span>${esc(lg.ok ? `Works with ${lg.model}.${lg.note ? ` ${lg.note}` : ''}` : lg.error)} <span style="opacity:.7">· ${esc(fmtDateTime(lg.at))}</span></span></div>` : ''}
          <form method="post" action="/admin/setup/gemini" data-busy="Testing…">
            <div class="fgrid">${field('key', 'Gemini API key', { type: 'password', placeholder: mask(config.gemini.apiKey) || 'AIza… or AQ.…', help: 'From aistudio.google.com → Get API key.', wide: true })}</div>
            <button class="btn dark">${icon('key')}Save &amp; test</button>
          </form>
        </div>
      </section>

      <section class="${stepCls(byKey.gym)}" id="gym">
        ${head(3, byKey.gym, 'Gym details')}
        <div class="step-b"><p class="help" style="margin:0 0 12px">Prices, timings, address and offers. The bot only says what is written here, and never sample values.</p>
          <a class="btn dark" href="/admin/gym">${icon('gym')}Edit gym details</a></div>
      </section>

      <section class="${stepCls(byKey.brochure)}" id="brochure">
        ${head(4, byKey.brochure, 'Brochure PDF')}
        <div class="step-b">
          <p class="help" style="margin:0 0 12px">Sent to every new lead after the first reply. PDF up to 15 MB. Upload a new one whenever prices change.</p>
          <input type="file" accept="application/pdf" id="pdf" hidden>
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
          <button type="button" class="btn dark" data-upload>${icon('upload')}${brochure.ready ? 'Replace brochure' : 'Upload brochure'}</button>
          ${brochure.ready || brochure.source === 'sample' ? `<a class="btn" href="/admin/brochure.pdf" target="_blank">${icon('file')}${brochure.ready ? 'Open current' : 'Open sample'}</a>` : ''}
          <span class="help" data-upload-msg style="margin:0"></span></div>
        </div>
      </section>

      <section class="${stepCls(byKey.owner)}" id="owner">
        ${head(5, byKey.owner, 'Owner alerts')}
        <div class="step-b">
          <form method="post" action="/admin/setup/owner">
            <div class="fgrid"><div class="wide"><label class="f" for="f-numbers">WhatsApp numbers that get alerts</label>
              <textarea class="fi" id="f-numbers" name="numbers" rows="3" placeholder="98765 43210&#10;91234 56789">${esc(ownerText)}</textarea>
              <span class="help">One per line. Alerts for a new lead, a booked trial and "needs a call". ${config.owner.alertTemplate ? `Template: <b>${esc(config.owner.alertTemplate)}</b>${lc?.info?.templateStatus ? ` (${esc(lc.info.templateStatus.toLowerCase())})` : ''}.` : 'An alert template is created when you connect WhatsApp.'}</span></div></div>
            <button class="btn dark">${icon('check')}Save numbers</button>
          </form>
        </div>
      </section>

      <section class="card step" id="website">
        <div class="step-h"><span class="step-n">${icon('spark')}</span><div><h2>Website</h2>
          <p>The gym's public page at ${esc(url)}/. Every button opens WhatsApp, so visitors land in the lead desk.</p></div></div>
        <div class="step-b"><div style="display:flex;gap:8px;flex-wrap:wrap">
          <a class="btn dark" href="/" target="_blank" rel="noopener">${icon('spark')}Open the website</a>
          <a class="btn" href="/admin/website" target="_blank" rel="noopener">${icon('file')}Preview with sample content</a></div>
          <p class="help" style="margin:10px 0 0">Visitors only see details that are filled in on the Gym details page.${botNumber || withoutPlaceholders(gym).whatsapp ? '' : ' WhatsApp buttons go live once WhatsApp is connected.'}</p></div>
      </section>

      <section class="card step ${setup.live ? 'done' : ''}" id="test">
        <div class="step-h"><span class="step-n">${setup.live ? icon('check') : 6}</span><div><h2>Try it</h2>
          <p>${setup.live && botNumber ? 'Send "Hi" from any phone other than the owner\'s. The reply, the brochure and the new lead appear within seconds.' : 'Available once the steps above are done.'}</p></div></div>
        ${setup.live && botNumber ? `<div class="step-b"><a class="btn red" href="https://wa.me/${esc(botNumber)}?text=${encodeURIComponent('Hi, I want to join the gym')}" target="_blank" rel="noopener">${icon('chat')}Message the bot</a></div>` : ''}
      </section>

      <script>
      (function(){
        document.querySelectorAll('[data-copy]').forEach(b=>b.addEventListener('click',async()=>{try{await navigator.clipboard.writeText(b.dataset.copy);b.lastChild.textContent='Copied';setTimeout(()=>b.lastChild.textContent='Copy',1500);}catch{}}));
        document.querySelectorAll('form[data-busy]').forEach(f=>f.addEventListener('submit',()=>{const b=f.querySelector('button');b.disabled=true;b.lastChild.textContent=f.dataset.busy;}));
        const pick=document.getElementById('pdf'),btn=document.querySelector('[data-upload]'),msg=document.querySelector('[data-upload-msg]');
        btn.addEventListener('click',()=>pick.click());
        pick.addEventListener('change',async()=>{const file=pick.files[0];if(!file)return;
          if(file.size>15*1024*1024){msg.textContent='That PDF is over 15 MB.';return;}
          btn.disabled=true;msg.textContent='Uploading…';
          try{const r=await fetch('/admin/setup/brochure',{method:'POST',headers:{'Content-Type':'application/pdf','X-File-Name':encodeURIComponent(file.name)},body:file});
            const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.error||'Upload failed');location.href='/admin/setup?ok=brochure#brochure';}
          catch(e){msg.textContent=e.message;btn.disabled=false;}});
      })();
      </script>`,
    }));
  });

  const back = (res, ok, anchor) => res.redirect(303, `/admin/setup?ok=${ok}#${anchor}`);
  const fail = (res, msg, anchor) => res.redirect(303, `/admin/setup?err=${encodeURIComponent(msg)}#${anchor}`);
  const trim = (v, max = 600) => String(v ?? '').trim().slice(0, max);

  r.post('/setup/whatsapp', sameOrigin, async (req, res) => {
    const w = config.whatsapp;
    const input = {
      token: trim(req.body.token, 1000) || w.token,
      phoneNumberId: trim(req.body.phoneNumberId).replace(/\D/g, '') || w.phoneNumberId,
      appId: trim(req.body.appId).replace(/\D/g, '') || w.appId,
      appSecret: trim(req.body.appSecret) || w.appSecret,
      wabaId: trim(req.body.wabaId).replace(/\D/g, '') || w.wabaId,
      pin: trim(req.body.pin).replace(/\D/g, ''),
    };
    const missing = [['token', 'Access token'], ['phoneNumberId', 'Phone number ID'], ['appId', 'App ID'], ['appSecret', 'App secret']]
      .filter(([k]) => !input[k]).map(([, label]) => label);
    if (missing.length) return fail(res, `Please fill in: ${missing.join(', ')}.`, 'whatsapp');

    const publicUrl = publicUrlOf(req);
    const result = await connectWhatsApp(input, { publicUrl, verifyToken: w.verifyToken, graphVersion: w.graphVersion, fetchImpl });
    const passed = (k) => result.steps.some((x) => x.key === k && x.state !== 'fail');
    const lastConnect = { at: new Date().toISOString(), ok: result.ok, steps: result.steps, info: result.info };
    if (passed('token') && passed('number')) {
      // The keys work: keep them, even if a later step (webhook, PIN) still needs fixing.
      saveSettings({
        whatsapp: { token: input.token, phoneNumberId: input.phoneNumberId, appId: input.appId, appSecret: input.appSecret, wabaId: result.info.wabaId || input.wabaId },
        ...(/^https:\/\//.test(publicUrl) ? { publicUrl } : {}),
        ...(result.info.templateStatus ? { owner: { alertTemplate: ALERT_TEMPLATE, alertTemplateLang: 'en' } } : {}),
        lastConnect,
      });
    } else {
      saveSettings({ lastConnect }); // remember why it failed; don't keep keys that don't work
    }
    log.info(`WhatsApp connect check: ${result.steps.map((x) => `${x.key}=${x.state}`).join(' ')}`);
    back(res, 'connected', 'whatsapp');
  });

  r.post('/setup/gemini', sameOrigin, async (req, res) => {
    const apiKey = trim(req.body.key, 300) || config.gemini.apiKey;
    if (!apiKey) return fail(res, 'Paste the Gemini API key first.', 'gemini');
    const t = await testGemini({ apiKey, model: config.gemini.model, fallbackModel: config.gemini.fallbackModel, fetchImpl });
    const lastGemini = { at: new Date().toISOString(), ok: t.ok, model: t.model, note: t.note ?? '', error: t.error ?? '' };
    saveSettings(t.ok ? { gemini: { apiKey, model: t.model }, lastGemini } : { lastGemini });
    back(res, 'gemini', 'gemini');
  });

  r.post('/setup/owner', sameOrigin, (req, res) => {
    const lines = String(req.body.numbers ?? '').split(/[,\n;]+/).map((x) => x.trim()).filter(Boolean);
    const numbers = parseNumbers(lines.join('\n'));
    if (numbers.length !== lines.length) return fail(res, 'One of the numbers does not look like a phone number. Use 10 digits, or the full number with country code.', 'owner');
    saveSettings({ owner: { numbers } });
    back(res, 'owner', 'owner');
  });

  r.post('/setup/brochure', sameOrigin, express.raw({ type: 'application/pdf', limit: '16mb' }), (req, res) => {
    if (!isPdf(req.body)) return res.status(400).json({ error: 'That file is not a PDF.' });
    let name = 'brochure.pdf';
    try { name = decodeURIComponent(req.get('x-file-name') ?? '') || name; } catch { /* keep default */ }
    saveUploadedBrochure(req.body, name);
    log.info(`Brochure uploaded (${req.body.length} bytes)`);
    res.json({ ok: true });
  });

  r.get('/brochure.pdf', (_req, res) => {
    const b = brochureInfo();
    const file = b.file ?? (b.source === 'sample' ? config.brochure.file : null);
    if (!file) return res.sendStatus(404);
    res.type('pdf').sendFile(file);
  });

  // ─── Gym details ────────────────────────────────────────────────────────
  r.get('/gym', (req, res) => res.send(page({ title: 'Gym details', active: 'gym', toast: TOASTS[req.query.ok], body: gymForm(gym) })));

  r.post('/gym', sameOrigin, (req, res) => {
    const next = gymFromForm(req.body, gym);
    if (!next.name) return res.status(400).send(page({ title: 'Gym details', active: 'gym', body: gymForm(gym, 'The gym name is needed.') }));
    saveGym(gym, next);
    log.info('Gym details saved from the admin page');
    res.redirect(303, '/admin/gym?ok=gym');
  });
}

// ─── Gym form ─────────────────────────────────────────────────────────────
const TEXT = [
  ['name', 'Gym name'], ['legalName', 'Registered business name (as on Udyam / GST)'], ['tagline', 'Tagline'], ['city', 'City'], ['frontDeskPhone', 'Front desk phone'],
  ['address', 'Full address', true], ['mapsLink', 'Google Maps link'], ['instagram', 'Instagram'], ['website', 'Website'],
  ['localTagline', 'Marathi / Hindi line on the website'], ['whatsapp', 'WhatsApp number for website buttons'],
];
const MORE = [['priceNote', 'Label for the prices (e.g. Winter special offer prices)'], ['admissionFee', 'Admission fee'], ['freeTrial', 'Free trial'], ['trainers', 'Trainers'], ['paymentModes', 'Payment modes']];
const LISTS = {
  batches: ['Batches', 'One batch per line'],
  facilities: ['Facilities', 'One per line'],
  offers: ['Current offers', 'One per line. Leave empty if there is no offer.'],
  neverPromise: ['The bot must never promise', 'One per line, e.g. guaranteed weight loss'],
  rules: ['Membership rules', 'One per line, e.g. Fees are not refundable'],
  slogans: ['Slogans', 'One per line. The first one is shown at the top of the website.'],
};
const PIPED = {
  timings: ['Timings', 'Days | Hours', (t) => [t.days, t.hours], ([days, hours]) => ({ days, hours })],
  plans: ['Membership plans', 'Plan | Price | What it includes', (p) => [p.name, p.price, p.includes], ([name, price, includes]) => ({ name, price, includes })],
  faqs: ['Common questions', 'Question | Answer', (f) => [f.q, f.a], ([q, a]) => ({ q, a })],
  otherPlans: ['Couple, personal and group training prices', 'Type | Duration | Price | Note', (p) => [p.category, p.duration, p.price, p.note], ([category, duration, price, note]) => ({ category, duration, price, note })],
  contacts: ['People to call', 'Name | Phone', (c) => [c.name, c.phone], ([name, phone]) => ({ name, phone })],
};

const isTodo = (v) => /\bTODO\b/.test(String(v ?? ''));
const rowText = (cells) => cells.map((c) => stripTodo(c)).filter((c, i, a) => c || i < a.length - 1).join(' | ');

function gymForm(gym, error = '') {
  const real = withoutPlaceholders(gym);
  const text = (k, label, wide) => {
    const v = gym[k] ?? '';
    return `<div${wide ? ' class="wide"' : ''}><label class="f" for="g-${k}">${label}${k === 'name' ? ' *' : ''}</label>
      <input class="fi" id="g-${k}" name="${k}" value="${esc(isTodo(v) ? '' : v)}" placeholder="${esc(isTodo(v) ? (/^e\.g\./i.test(stripTodo(v)) ? stripTodo(v) : `e.g. ${stripTodo(v)}`) : '')}" maxlength="400"${k === 'name' ? ' required' : ''}></div>`;
  };
  const area = (k, label, help, valueLines, sampleLines) => `<div class="wide"><label class="f" for="g-${k}">${label}</label>
    <textarea class="fi" id="g-${k}" name="${k}" rows="${Math.max(3, Math.min(10, (valueLines.length || sampleLines.length) + 1))}" placeholder="${esc(sampleLines.join('\n'))}">${esc(valueLines.join('\n'))}</textarea>
    <span class="help">${help}</span></div>`;
  const list = (k) => {
    const items = gym[k] ?? [];
    return area(k, LISTS[k][0], LISTS[k][1], (real[k] ?? []), items.filter(isTodo).map(stripTodo));
  };
  const piped = (k) => {
    const [label, help, toCells] = PIPED[k];
    const items = gym[k] ?? [];
    const done = items.filter((x) => !toCells(x).some(isTodo)).map((x) => rowText(toCells(x)));
    const sample = items.filter((x) => toCells(x).some(isTodo)).map((x) => rowText(toCells(x)));
    return area(k, label, `${help} – one per line.`, done, sample);
  };
  const gaps = [];
  const left = JSON.stringify(gym).match(/\bTODO\b/g)?.length ?? 0;
  if (left) gaps.push(`${left} sample value${left === 1 ? '' : 's'} (shown in grey) are not used by the bot until you type the real ones.`);

  return `<div data-no-refresh></div>
    <div class="ph"><div><h1>Gym details</h1><p>The bot answers only from what is written here. Grey text is a sample to show the format.</p></div></div>
    ${error ? `<div class="note bad" role="alert">${icon('alert')}<span>${esc(error)}</span></div>` : ''}
    ${gaps.length ? `<div class="note warn">${icon('alert')}<span>${esc(gaps.join(' '))}</span></div>` : ''}
    <form class="gform" method="post" action="/admin/gym">
      <section class="card"><div class="card-h"><h2>WhatsApp welcome</h2><small>The first reply to every new enquiry; the brochure PDF is sent right after it</small></div>
        <div class="card-b"><div class="fgrid"><div class="wide"><label class="f" for="g-welcomeMessage">Welcome message</label>
          <textarea class="fi" id="g-welcomeMessage" name="welcomeMessage" rows="14" maxlength="1500">${esc(isTodo(gym.welcomeMessage) ? '' : (gym.welcomeMessage ?? ''))}</textarea>
          <span class="help">{greeting} becomes Good morning / Good afternoon / Good evening. *Text between stars* shows in bold on WhatsApp. Leave empty to let the AI write the first reply instead.</span></div>
          <div class="wide"><label class="f" for="g-handoverMessage">When the team takes over</label>
          <textarea class="fi" id="g-handoverMessage" name="handoverMessage" rows="12" maxlength="1500">${esc(isTodo(gym.handoverMessage) ? '' : (gym.handoverMessage ?? ''))}</textarea>
          <span class="help">Sent once when a lead asks for a lower price, a discount, a call or a person. After it the bot stops replying to that lead and the lead shows in Needs a call. Leave empty to let the AI word it.</span></div></div></div></section>
      <section class="card"><div class="card-h"><h2>Basics</h2><small>Shown when people ask where you are</small></div>
        <div class="card-b"><div class="fgrid">${TEXT.map(([k, l, w]) => text(k, l, w)).join('')}${piped('contacts')}${list('slogans')}</div></div></section>
      <section class="card"><div class="card-h"><h2>Prices and plans</h2><small>Write prices exactly as you quote them, e.g. ₹1,500</small></div>
        <div class="card-b"><div class="fgrid">${piped('plans')}${piped('otherPlans')}${MORE.map(([k, l]) => text(k, l)).join('')}${list('offers')}${list('rules')}</div></div></section>
      <section class="card"><div class="card-h"><h2>Timings and batches</h2></div>
        <div class="card-b"><div class="fgrid">${piped('timings')}${list('batches')}</div></div></section>
      <section class="card"><div class="card-h"><h2>Facilities and questions</h2></div>
        <div class="card-b"><div class="fgrid">${list('facilities')}${piped('faqs')}${list('neverPromise')}</div></div></section>
      <div class="savebar"><a class="btn" href="/admin/setup">Cancel</a><button class="btn dark">${icon('check')}Save gym details</button></div>
    </form>`;
}

function gymFromForm(body, gym) {
  const one = (k) => String(body[k] ?? '').trim().slice(0, 400);
  const lines = (k) => String(body[k] ?? '').split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 40).map((x) => x.slice(0, 400));
  const next = { ...withoutPlaceholders(gym) };
  for (const [k] of [...TEXT, ...MORE]) next[k] = one(k);
  next.handoverMessage = String(body.handoverMessage ?? '').replace(/\r\n?/g, '\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, 1500);
  next.welcomeMessage = String(body.welcomeMessage ?? '').replace(/\r\n?/g, '\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, 1500);
  for (const k of Object.keys(LISTS)) next[k] = lines(k);
  for (const [k, [, , , fromCells]] of Object.entries(PIPED)) {
    next[k] = lines(k).map((l) => fromCells(l.split('|').map((c) => c.trim()))).map((o) => Object.fromEntries(Object.entries(o).map(([a, b]) => [a, b ?? ''])));
  }
  delete next._readme;
  return next;
}
