import express from 'express';
import { config } from '../config.js';
import { formatPhone, normalizePhone } from '../phone.js';
import { statusOf, STAGE_LABELS } from '../leads/columns.js';
import { excelBuffer } from '../leads/excel.js';
import { requireLogin, sameOrigin, startSession, endSession, checkPassword, tooManyFails, recordFail, safeNext, requireSetupPin, checkSetupPin, unlockSetup, lockSetup, setupPinOn } from './auth.js';
import { esc, icon, avatar, ago, fmtDateTime, fmtTime, dayKey, layout, statusPill, ticks } from './ui.js';
import { loginPage } from './login-page.js';
import { setupChecks } from '../setup.js';
import { mountSetupPages } from './setup-pages.js';
import { renderSite } from '../web/site.js';

const TOASTS = { sent: 'Message sent on WhatsApp', paused: 'Bot paused for this lead', resumed: 'Bot will reply again', saved: 'Lead updated' };
const TABS = [
  ['all', 'All'], ['call', 'Needs a call'], ['new', 'New today'], ['interested', 'Interested'],
  ['trial', 'Trial booked'], ['joined', 'Joined'], ['lost', 'Not interested'],
];

const listTitle = (k) => (k === 'all' ? 'All leads' : TABS.find(([x]) => x === k)?.[1] ?? 'Leads');

function tagsOf(c, today) {
  const t = ['all'];
  if (c.paused || c.lead.needsFollowup) t.push('call');
  if (dayKey(c.createdAt) === today) t.push('new');
  if (c.lead.stage === 'interested') t.push('interested');
  if (c.lead.stage === 'trial_booked') t.push('trial');
  if (c.lead.stage === 'joined') t.push('joined');
  if (c.optedOut || c.lead.stage === 'not_interested') t.push('lost');
  return t;
}

const nameOf = (c) => c.lead.name || c.profileName || formatPhone(c.phone);
const isAd = (c) => /ad/i.test(c.source);
const SHORT_STATUS = { 'Needs call (handed to staff)': 'Needs a call', 'Trial / visit booked': 'Trial booked' };
/** One line for the leads list, like a chat list: "📄 Brochure", "🎤 Voice note", or the text. */
const preview = (m) => (m.text === '[Brochure PDF sent]' ? '📄 Brochure PDF'
  : m.type === 'audio' ? '🎤 Voice note' : m.type === 'image' ? '📷 Photo' : String(m.text ?? '').replace(/\s+/g, ' '));

/** Leads per day for the last 14 days: one dark bar for today, grey before. */
function trendChart(all) {
  const days = [...Array(14)].map((_, i) => {
    const d = new Date(Date.now() - (13 - i) * 86400_000);
    return { key: dayKey(d), d };
  });
  const counts = Object.fromEntries(days.map((x) => [x.key, 0]));
  for (const c of all) { const k = dayKey(c.createdAt); if (k in counts) counts[k]++; }
  const values = days.map((x) => counts[x.key]);
  const peak = Math.max(...values);
  const step = Math.max(1, Math.ceil(Math.max(peak, 4) / 4));
  const top = step * 4;

  const W = 640; const H = 210; const L = 30; const R = 6; const T = 22; const B = 26;
  const pw = W - L - R; const ph = H - T - B; const slot = pw / days.length; const bw = Math.min(26, slot * 0.58);
  const y = (v) => T + ph - (v / top) * ph;
  const label = (d) => new Intl.DateTimeFormat('en-IN', { timeZone: config.timezone, day: 'numeric', month: 'short' }).format(d);
  const bar = (x, yy, w, h) => {
    if (h <= 0) return '';
    const r = Math.min(4, w / 2, h);
    return `M${x},${yy + h}V${yy + r}Q${x},${yy} ${x + r},${yy}H${x + w - r}Q${x + w},${yy} ${x + w},${yy + r}V${yy + h}Z`;
  };
  const peakIdx = values.lastIndexOf(peak);

  const grid = [0, top / 2, top].map((v) => `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/>`).join('');
  const yAxis = [0, top / 2, top].map((v) => `<text x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${v}</text>`).join('');
  const cols = days.map((x, i) => {
    const v = values[i];
    const cx = L + slot * i + slot / 2;
    const today = i === days.length - 1;
    const tip = `${today ? 'Today' : label(x.d)} · <b>${v}</b> lead${v === 1 ? '' : 's'}`;
    const showLbl = v > 0 && (today || i === peakIdx);
    return `<g class="col" data-tip="${esc(tip)}">
      <rect class="hit" x="${L + slot * i}" y="${T}" width="${slot}" height="${ph}"/>
      <path class="bar${today ? ' today' : ''}" d="${bar(cx - bw / 2, y(v), bw, T + ph - y(v))}"/>
      ${showLbl ? `<text class="lbl" x="${cx}" y="${y(v) - 6}" text-anchor="middle">${v}</text>` : ''}
      ${i % 3 === 1 || today ? `<text class="axis-x" x="${cx}" y="${H - 6}" text-anchor="middle" fill="var(--faint)" font-size="11">${today ? 'Today' : label(x.d)}</text>` : ''}
    </g>`;
  }).join('');

  const week = values.slice(-7).reduce((a, b) => a + b, 0);
  const prevWeek = values.slice(0, 7).reduce((a, b) => a + b, 0);
  return {
    week,
    prevWeek,
    html: `<div class="chart" data-chart>
      <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="New leads per day, last 14 days. ${values.join(', ')}.">
        <g class="grid">${grid}</g><g class="axis">${yAxis}</g>${cols}
      </svg><div class="tip" role="presentation"></div>
      <details class="tableview"><summary>View as table</summary><table>${days.map((x, i) => `<tr><th>${label(x.d)}</th><td class="num">${values[i]}</td></tr>`).join('')}</table></details>
    </div>
    <script>
    (function(){const box=document.querySelector('[data-chart]');const tip=box.querySelector('.tip');
      box.querySelectorAll('g.col').forEach(g=>{
        g.addEventListener('mouseenter',()=>{const b=g.querySelector('.hit').getBoundingClientRect();const r=box.getBoundingClientRect();
          const bar=g.querySelector('.bar').getBoundingClientRect();tip.innerHTML=g.dataset.tip;
          tip.style.left=(b.left-r.left+b.width/2)+'px';tip.style.top=((bar.height?bar.top:b.bottom)-r.top)+'px';tip.classList.add('on');});
        g.addEventListener('mouseleave',()=>tip.classList.remove('on'));});
    })();
    </script>`,
  };
}

function pipeline(all) {
  const stages = [
    ['new', 'New', (c) => c.lead.stage === 'new' && !c.optedOut],
    ['all', 'Contacted', (c) => c.lead.stage === 'engaged' && !c.optedOut],
    ['interested', 'Interested', (c) => c.lead.stage === 'interested' && !c.optedOut],
    ['trial', 'Trial booked', (c) => c.lead.stage === 'trial_booked'],
    ['joined', 'Joined', (c) => c.lead.stage === 'joined'],
    ['lost', 'Not interested', (c) => c.optedOut || c.lead.stage === 'not_interested'],
  ].map(([tab, label, f]) => ({ tab, label, n: all.filter(f).length }));
  const max = Math.max(1, ...stages.map((s) => s.n));
  const pct = (n) => (all.length ? Math.round((n / all.length) * 100) : 0);
  const trials = all.filter((c) => ['trial_booked', 'joined'].includes(c.lead.stage)).length;
  return `<div class="pipe">${stages.map((s) => `<a href="/admin?tab=${s.tab}#leads"><span>${s.label}</span><span class="track"><span style="width:${(s.n / max) * 100}%"></span></span><span class="n num">${s.n}</span></a>`).join('')}</div>
    <div class="pipe-foot">
      <div><b class="num">${pct(trials)}%</b>Reach a trial</div>
      <div><b class="num">${pct(all.filter((c) => c.lead.stage === 'joined').length)}%</b>Join</div>
      <div><b class="num">${pct(all.filter(isAd).length)}%</b>From ads</div>
    </div>`;
}

function leadRow(c, today) {
  const l = c.lead;
  const lastMsg = c.messages.at(-1);
  const q = [nameOf(c), c.profileName, c.phone, formatPhone(c.phone), l.goal, l.planInterest, c.source, c.adHeadline, c.leadId, l.summary].join(' ').toLowerCase();
  return `<tr data-tags="${tagsOf(c, today).join(' ')}" data-q="${esc(q)}" data-href="/admin/c/${c.phone}">
    <td class="c-who"><a class="who" href="/admin/c/${c.phone}">${avatar(nameOf(c), c.phone)}<span><b>${esc(nameOf(c))}${c.paused || l.needsFollowup ? '<span class="flag" title="Needs a call"></span>' : ''}</b><small class="num">${esc(formatPhone(c.phone))}</small></span></a></td>
    <td class="c-status">${statusPill(c, statusOf(c))}</td>
    <td class="c-goal">${l.goal || l.planInterest ? `<div class="interest">${l.goal ? `<span class="chip">${esc(l.goal)}</span>` : ''}${l.planInterest ? `<small>${esc(l.planInterest)}</small>` : ''}</div>` : '<span class="when">—</span>'}</td>
    <td class="c-visit">${esc(l.visitDateTime) || '<span class="when">—</span>'}</td>
    <td class="c-src"><span class="src${isAd(c) ? ' ad' : ''}" title="${esc(c.adHeadline)}">${icon(isAd(c) ? 'megaphone' : 'chat')}${isAd(c) ? 'Meta ad' : esc(c.source)}</span></td>
    <td class="c-last col-last"><div class="last last-line">${lastMsg ? `${ticks(lastMsg)}<span class="txt">${esc(preview(lastMsg))}</span>` : ''}</div></td>
    <td class="c-when"><span class="when" title="${esc(fmtDateTime(c.updatedAt))}">${ago(c.updatedAt)}</span></td>
    <td class="c-act"><div class="qa"><a class="wa" href="https://wa.me/${c.phone}" target="_blank" rel="noopener" aria-label="Open ${esc(nameOf(c))} in WhatsApp" title="Open in WhatsApp">${icon('whatsapp')}</a><a href="tel:+${c.phone}" aria-label="Call ${esc(nameOf(c))}" title="Call">${icon('phone')}</a></div></td>
  </tr>`;
}

function renderMessage(m, prevDay) {
  const day = dayKey(m.at);
  let sep = '';
  if (day !== prevDay) {
    const today = dayKey(new Date());
    const yest = dayKey(new Date(Date.now() - 86400_000));
    const label = day === today ? 'Today' : day === yest ? 'Yesterday'
      : new Intl.DateTimeFormat('en-IN', { timeZone: config.timezone, weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(m.at));
    sep = `<div class="day">${label}</div>`;
  }
  let body;
  if (m.text === '[Brochure PDF sent]') {
    body = `<div class="doc">${icon('file')}<span><b>${esc(config.brochure.filename)}</b><small>PDF · sent automatically</small></span></div>`;
  } else if (m.type === 'audio') {
    body = `<span class="media-tag">${icon('mic')}Voice note</span>\n${esc(m.text.replace(/^\[Voice note\]\s*/, '') || '(could not transcribe)')}`;
  } else if (m.type === 'image') {
    body = `<span class="media-tag">${icon('file')}Photo</span>\n${esc(m.text.replace(/^\[Photo\]\s*/, ''))}`;
  } else {
    body = esc(m.text);
  }
  const tag = m.role === 'bot' ? `<div class="who-tag">${icon('bot')}Bot</div>` : m.role === 'staff' ? `<div class="who-tag">${icon('users')}Team</div>` : '';
  return `${sep}<div class="msg ${m.role}${m.failed ? ' failed' : ''}">${tag}${body}<div class="t">${fmtTime(m.at)}${ticks(m)}</div>${m.failed ? `<div class="err">Not delivered: ${esc(m.failed)}</div>` : ''}</div>`;
}

export function createAdminRouter({ bot, store, gym, fetchImpl }) {
  const r = express.Router();
  r.use((_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
  r.use(express.urlencoded({ extended: false, limit: '20kb' }));

  const status = () => {
    const s = setupChecks(gym);
    const test = [config.whatsapp.dryRun && 'not sending', config.gemini.fake && 'test AI'].filter(Boolean).join(' · ');
    return {
      live: s.live, setupLeft: s.left,
      detail: s.live ? `Gemini · ${config.gemini.model}` : s.left ? `${s.left} setup step${s.left === 1 ? '' : 's'} left` : test,
    };
  };
  const counts = () => {
    const all = store.all();
    const today = dayKey(new Date());
    return {
      all: all.length,
      call: all.filter((c) => c.paused || c.lead.needsFollowup).length,
      today: all.filter((c) => dayKey(c.createdAt) === today).length,
      trial: all.filter((c) => c.lead.stage === 'trial_booked').length,
    };
  };

  r.get('/login', (req, res) => {
    if (!config.admin.password) return res.status(404).type('text').send('Admin page is off: set ADMIN_PASSWORD.');
    res.send(loginPage({ next: safeNext(req.query.next) }));
  });
  r.post('/login', sameOrigin, (req, res) => {
    const next = safeNext(req.body.next);
    if (tooManyFails(req.ip)) return res.status(429).send(loginPage({ error: 'Too many attempts. Try again in 15 minutes.', next }));
    const who = checkPassword(String(req.body.user ?? '').trim(), String(req.body.password ?? ''));
    if (!who) {
      recordFail(req.ip);
      return res.status(401).send(loginPage({ error: 'Wrong username or password.', next }));
    }
    startSession(req, res, who);
    res.redirect(303, next);
  });
  r.post('/logout', sameOrigin, (_req, res) => { endSession(res); res.redirect(303, '/admin/login'); });

  r.use(requireLogin);

  r.get('/api/version', (_req, res) => res.json({ v: store.version }));

  // The public website with the sample values filled in, for staff only.
  r.get('/website', (_req, res) => res.send(renderSite(gym, { sample: true })));

  // The Setup page holds the WhatsApp and AI keys: it needs the Setup PIN as well.
  const pinPage = (next, error = '') => layout({
    title: 'Setup is locked', active: 'setup', counts: counts(), status: status(),
    body: `<div data-no-refresh></div><div class="ph"><div><h1>Setup is locked</h1><p>The Setup page holds the WhatsApp and AI keys. Enter the 6-digit Setup PIN to open it.</p></div></div>
      ${error ? `<div class="note bad" role="alert">${icon('alert')}<span>${esc(error)}</span></div>` : ''}
      <section class="card" style="max-width:420px"><div class="card-b">
        <form method="post" action="/admin/setup-pin">
          <input type="hidden" name="next" value="${esc(next)}">
          <label class="f" for="pin">Setup PIN</label>
          <input class="fi" id="pin" name="pin" inputmode="numeric" autocomplete="off" pattern="[0-9]{6}" maxlength="6" placeholder="6 digits" required autofocus style="letter-spacing:.4em;font-size:20px">
          <p style="margin:16px 0 0"><button class="btn dark">${icon('key')}Open Setup</button></p>
        </form>
      </div></section>`,
  });
  const setupNext = (n) => (typeof n === 'string' && /^\/admin\/setup([/?#][\w\-./?=&%#]*)?$/.test(n) ? n : '/admin/setup');
  r.get('/setup-pin', (req, res) => (setupPinOn() ? res.send(pinPage(setupNext(req.query.next))) : res.redirect(303, '/admin/setup')));
  r.post('/setup-pin', sameOrigin, (req, res) => {
    const next = setupNext(req.body.next);
    const ipKey = `pin:${req.ip}`;
    if (tooManyFails(ipKey)) return res.status(429).send(pinPage(next, 'Too many wrong PINs. Try again in 15 minutes.'));
    if (!checkSetupPin(req.body.pin)) {
      recordFail(ipKey);
      return res.status(401).send(pinPage(next, 'Wrong PIN.'));
    }
    unlockSetup(req, res);
    res.redirect(303, next);
  });
  r.post('/setup-lock', sameOrigin, (_req, res) => { lockSetup(res); res.redirect(303, '/admin'); });
  r.use((req, res, next) => (req.path === '/setup' || req.path.startsWith('/setup/') ? requireSetupPin(req, res, next) : next()));

  mountSetupPages(r, { gym, fetchImpl, page: (opts) => layout({ ...opts, counts: counts(), status: status() }) });

  r.get('/', (req, res) => {
    const all = store.all();
    const today = dayKey(new Date());
    const yesterday = dayKey(new Date(Date.now() - 86400_000));
    const c = counts();
    const joined = all.filter((x) => x.lead.stage === 'joined').length;
    const newYesterday = all.filter((x) => dayKey(x.createdAt) === yesterday).length;
    const trend = trendChart(all);
    const tab = TABS.some(([k]) => k === req.query.tab) ? req.query.tab : 'all';
    const tabCount = (k) => all.filter((x) => tagsOf(x, today).includes(k)).length;
    const rows = [...all].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).map((x) => leadRow(x, today)).join('');
    const dateLine = new Intl.DateTimeFormat('en-IN', { timeZone: config.timezone, weekday: 'long', day: 'numeric', month: 'long' }).format(new Date());
    const kpi = (ic, label, value, sub, cls = '', href = '') => `<${href ? `a href="${href}"` : 'div'} class="card kpi ${cls}"><div class="k-top">${label}<span class="k-ic">${icon(ic)}</span></div><div class="k-val num">${value}</div><div class="k-sub">${sub}</div></${href ? 'a' : 'div'}>`;
    const delta = trend.week - trend.prevWeek;
    const st = status();

    res.send(layout({
      title: 'Dashboard', active: req.query.tab ? tab : 'dashboard', counts: c, status: st, toast: TOASTS[req.query.ok],
      // Phones: Home = the overview; Leads / Calls / Trials = straight to that list.
      bodyClass: req.query.tab ? 'list-view' : 'home-view',
      body: `
      ${st.setupLeft ? `<div class="setup-banner">${icon('alert')}<div><b>The bot is not answering leads yet.</b> ${st.setupLeft} setup step${st.setupLeft === 1 ? '' : 's'} left.</div><a class="btn" href="/admin/setup">Finish setup</a></div>` : ''}
      <div class="ph"><div><h1 data-title>${req.query.tab ? esc(listTitle(tab)) : 'Leads'}</h1><p>${dateLine}</p></div>
        <div class="actions"><a class="btn" href="/admin/leads.xlsx">${icon('download')}Excel</a></div></div>

      <section class="kpis" aria-label="Summary">
        ${kpi('users', 'Total leads', c.all, `${trend.week} this week${trend.prevWeek || trend.week ? ` · ${delta >= 0 ? '+' : ''}${delta} vs last` : ''}`, '', '/admin?tab=all#leads')}
        ${kpi('spark', 'New today', c.today, `${newYesterday} yesterday`, '', '/admin?tab=new#leads')}
        ${kpi('phone', 'Needs a call', c.call, c.call ? 'Waiting for the team' : 'All caught up', c.call ? 'alert' : '', '/admin?tab=call#leads')}
        ${kpi('calendar', 'Trials booked', c.trial, 'Visits and free trials', '', '/admin?tab=trial#leads')}
        ${kpi('trophy', 'Joined', joined, all.length ? `${Math.round((joined / all.length) * 100)}% of all leads` : 'Mark leads as Joined', '', '/admin?tab=joined#leads')}
      </section>

      <section class="grid2">
        <div class="card"><div class="card-h"><h2>New leads per day</h2><small>Last 14 days</small></div><div class="card-b">${trend.html}</div></div>
        <div class="card"><div class="card-h"><h2>Pipeline</h2><small>Where every lead is now</small></div><div class="card-b">${pipeline(all)}</div></div>
      </section>

      <section class="card" id="leads" aria-label="Lead list">
        <div class="toolbar">
          <div class="tabs" role="tablist">${TABS.map(([k, label]) => `<button class="tab${k === tab ? ' on' : ''}${k === 'call' && tabCount('call') ? ' hot' : ''}" role="tab" data-tab="${k}" data-title="${esc(listTitle(k))}" aria-selected="${k === tab}">${label}<span class="c num">${tabCount(k)}</span></button>`).join('')}</div>
          <label class="search">${icon('search')}<span class="sr">Search leads</span><input type="search" placeholder="Search name, phone, goal…" data-search></label>
        </div>
        ${all.length ? `<div style="overflow-x:auto"><table class="tbl">
          <thead><tr><th>Lead</th><th>Status</th><th>Interest</th><th>Visit / trial</th><th>Source</th><th class="col-last">Last message</th><th>Active</th><th class="c-act"><span class="sr">Quick actions</span></th></tr></thead>
          <tbody>${rows}</tbody></table></div>
          <div class="empty" data-none hidden>${icon('search')}<b>No leads match</b>Try another tab or search.</div>`
    : `<div class="empty">${icon('chat')}<b>No leads yet</b>They appear here the moment someone messages the gym's WhatsApp number.</div>`}
      </section>
      <script>
      (function(){
        const rows=[...document.querySelectorAll('tr[data-tags]')];const none=document.querySelector('[data-none]');
        const input=document.querySelector('[data-search]');let tab=${JSON.stringify(tab)};
        function apply(){const q=(input.value||'').toLowerCase().trim();const qd=q.replace(/\\D/g,'');let shown=0;
          rows.forEach(r=>{const ok=r.dataset.tags.split(' ').includes(tab)&&(!q||r.dataset.q.includes(q)||(qd.length>2&&r.dataset.q.includes(qd)));r.hidden=!ok;if(ok)shown++;});
          if(none)none.hidden=shown>0||!rows.length;}
        document.querySelectorAll('[data-tab]').forEach(b=>b.addEventListener('click',()=>{tab=b.dataset.tab;
          document.querySelectorAll('[data-tab]').forEach(x=>{x.classList.toggle('on',x===b);x.setAttribute('aria-selected',x===b);});
          history.replaceState(null,'','/admin?tab='+tab+'#leads');
          const h=document.querySelector('[data-title]');if(h&&document.body.classList.contains('list-view'))h.textContent=b.dataset.title;
          const bar=({call:'call',trial:'trial'})[tab]||'all';
          document.querySelectorAll('.tabbar [data-keys]').forEach(a=>{const on=a.dataset.keys.split(' ').includes(bar);a.classList.toggle('on',on);on?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current');});
          apply();}));
        input&&input.addEventListener('input',apply);
        const onChip=document.querySelector('.tab.on');if(onChip&&onChip.parentElement.scrollWidth>onChip.parentElement.clientWidth)onChip.parentElement.scrollLeft=onChip.offsetLeft-16;
        rows.forEach(r=>r.addEventListener('click',e=>{if(!e.target.closest('a'))location.href=r.dataset.href;}));
        apply();
      })();
      </script>`,
    }));
  });

  r.get('/leads.xlsx', async (_req, res) => {
    const buf = await excelBuffer(store.all());
    res.set({
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="body-temple-leads-${dayKey(new Date())}.xlsx"`,
    }).send(Buffer.from(buf));
  });

  const findConv = (req, res, next) => {
    req.conv = store.get(normalizePhone(req.params.phone));
    if (!req.conv) {
      return res.status(404).send(layout({ title: 'Not found', counts: counts(), status: status(), body: `<a class="back" href="/admin">${icon('back')}All leads</a><div class="card empty">${icon('search')}<b>Lead not found</b></div>` }));
    }
    next();
  };

  r.get('/c/:phone', findConv, (req, res) => {
    const c = req.conv;
    const l = c.lead;
    const windowOpen = Date.now() - Date.parse(c.lastUserAt) < 24 * 3600_000;
    const resumesAt = c.paused && c.pausedAt ? new Date(Date.parse(c.pausedAt) + config.handoverHours * 3600_000).toISOString() : null;
    const fact = (k, v, full = false) => `<div class="${full ? 'full' : ''}"><small>${k}</small><span class="${v ? '' : 'dim'}">${v ? esc(v) : 'Not yet'}</span></div>`;
    let prevDay = null;
    const msgs = c.messages.map((m) => { const h = renderMessage(m, prevDay); prevDay = dayKey(m.at); return h; }).join('');
    const stageOpts = Object.entries(STAGE_LABELS).map(([k, v]) => `<option value="${k}"${k === l.stage ? ' selected' : ''}>${v}</option>`).join('');
    const pauseForm = c.paused
      ? `<form method="post" action="/admin/c/${c.phone}/resume"><button class="btn green">${icon('play')}Resume bot</button></form>`
      : `<form method="post" action="/admin/c/${c.phone}/pause"><button class="btn">${icon('pause')}Pause bot</button></form>`;

    res.send(layout({
      title: nameOf(c), active: '', counts: counts(), status: status(), toast: TOASTS[req.query.ok],
      bodyClass: `chat-page${c.paused ? ' paused-chat' : ''}`,
      body: `
      <header class="m-chat-h">
        <a href="/admin#leads" aria-label="Back to leads">${icon('back')}</a>
        ${avatar(nameOf(c), c.phone)}
        <div class="mh-who"><b>${esc(nameOf(c))}</b><small class="num">${esc(SHORT_STATUS[statusOf(c)] ?? statusOf(c))} · ${esc(formatPhone(c.phone))}</small></div>
        <a class="wa" href="https://wa.me/${c.phone}" target="_blank" rel="noopener" aria-label="Open in WhatsApp">${icon('whatsapp')}</a>
        <a href="tel:+${c.phone}" aria-label="Call">${icon('phone')}</a>
        <a href="#info" aria-label="Lead details">${icon('info')}</a>
      </header>
      <a class="back" href="/admin#leads">${icon('back')}All leads</a>
      <div class="lead-h">
        ${avatar(nameOf(c), c.phone, 'lg')}
        <div><h1>${esc(nameOf(c))}</h1>
          <div class="meta"><span class="num">${esc(formatPhone(c.phone))}</span><span>·</span><span>${esc(c.leadId)}</span><span>·</span><span>since ${esc(fmtDateTime(c.createdAt))}</span>${statusPill(c, statusOf(c))}</div></div>
        <div class="actions">
          <a class="btn dark" href="tel:+${c.phone}">${icon('phone')}Call</a>
          <a class="btn wa" href="https://wa.me/${c.phone}" target="_blank" rel="noopener">${icon('whatsapp')}WhatsApp</a>
          ${pauseForm}
        </div>
      </div>
      ${c.paused ? `<div class="banner paused">${icon('pause')}<div><b>The bot is paused for this chat.</b> ${esc(c.pauseReason)}${resumesAt ? ` · It resumes by itself ${esc(fmtDateTime(resumesAt))}.` : ''}</div></div>` : ''}
      <div class="lead-grid">
        <div class="side-stack" id="info">
          <div class="card"><div class="card-h"><h2>Details</h2><small>Collected by the bot</small></div><div class="card-b"><div class="facts">
            ${fact('Goal', l.goal)}${fact('Plan', l.planInterest)}
            ${fact('Preferred time', l.preferredTime)}${fact('Visit / trial', l.visitDateTime)}
            ${fact('Language', l.language)}${fact('WhatsApp name', c.profileName)}
            ${fact('Source', isAd(c) ? `Meta ad${c.adHeadline ? ` – ${c.adHeadline}` : ''}` : c.source, true)}
            ${fact('Brochure', c.brochureSentAt ? `Sent ${fmtDateTime(c.brochureSentAt)}` : '')}${fact('Last active', ago(c.lastUserAt))}
            ${fact('Bot notes', l.summary, true)}
          </div></div></div>
          <form class="card" method="post" action="/admin/c/${c.phone}/update"><div class="card-h"><h2>Update lead</h2></div><div class="card-b">
            <label class="f" for="stage">Status</label><select class="in" id="stage" name="stage">${stageOpts}</select>
            <label class="check"><input type="checkbox" name="followup" value="1"${l.needsFollowup ? ' checked' : ''}>Needs a call / follow-up</label>
            <label class="f" for="notes">Team notes</label><textarea class="in" id="notes" name="notes" maxlength="1000" placeholder="e.g. Called on Monday, coming Saturday with a friend">${esc(c.staffNotes ?? '')}</textarea>
            <p style="margin:12px 0 0"><button class="btn dark">${icon('check')}Save</button></p>
          </div></form>
        </div>
        <div class="card chatcard">
          <div class="chat-h">${icon('chat')}<b>WhatsApp chat</b><span>${c.messages.length} messages</span><span class="live"><i></i>Live</span></div>
          <div class="chat" data-chat>${msgs || '<div class="day">No messages yet</div>'}</div>
          ${windowOpen
    ? `<form class="composer" method="post" action="/admin/c/${c.phone}/reply"><textarea name="text" rows="1" required maxlength="4000" placeholder="Reply as Body Temple…" data-composer></textarea><button class="btn send" aria-label="Send">${icon('send')}<span class="lbl">Send</span></button></form>
             <div class="hint">Sent from the gym's WhatsApp number. The bot pauses for this chat when you reply. ⌘/Ctrl + Enter to send.</div>`
    : `<div class="composer-note">${icon('alert')}<span>It's been more than 24 hours since ${esc(nameOf(c))} last wrote, so WhatsApp only allows pre-approved templates. Call them, or message them from a phone.</span></div>`}
        </div>
      </div>
      <script>
      (function(){const chat=document.querySelector('[data-chat]');if(chat)chat.scrollTop=chat.scrollHeight;
        const t=document.querySelector('[data-composer]');if(!t)return;
        const fit=()=>{t.style.height='auto';t.style.height=Math.min(t.scrollHeight,160)+'px';};t.addEventListener('input',fit);
        t.addEventListener('keydown',e=>{if(e.key==='Enter'&&(e.metaKey||e.ctrlKey)){e.preventDefault();t.form.requestSubmit();}});
        t.form.addEventListener('submit',()=>{const b=t.form.querySelector('button');b.disabled=true;b.querySelector('.lbl').textContent='Sending…';});
      })();
      </script>`,
    }));
  });

  const back = (res, c, ok) => res.redirect(303, `/admin/c/${c.phone}?ok=${ok}`);
  r.post('/c/:phone/pause', sameOrigin, findConv, (req, res) => { bot.setPaused(req.conv.phone, true, 'Paused by the team'); back(res, req.conv, 'paused'); });
  r.post('/c/:phone/resume', sameOrigin, findConv, (req, res) => { bot.setPaused(req.conv.phone, false); back(res, req.conv, 'resumed'); });
  r.post('/c/:phone/update', sameOrigin, findConv, (req, res) => {
    bot.updateLead(req.conv.phone, {
      stage: String(req.body.stage ?? ''),
      needsFollowup: req.body.followup === '1',
      staffNotes: String(req.body.notes ?? '').trim().slice(0, 1000),
    });
    back(res, req.conv, 'saved');
  });
  r.post('/c/:phone/reply', sameOrigin, findConv, async (req, res) => {
    const text = String(req.body.text ?? '').trim();
    if (!text) return res.redirect(303, `/admin/c/${req.conv.phone}`);
    try {
      await bot.staffReply(req.conv.phone, text);
      back(res, req.conv, 'sent');
    } catch (err) {
      res.status(502).send(layout({
        title: 'Not sent', counts: counts(), status: status(),
        body: `<a class="back" href="/admin/c/${req.conv.phone}">${icon('back')}Back to chat</a><div class="card empty">${icon('alert')}<b>WhatsApp did not accept the message</b>${esc(err.message)}</div>`,
      }));
    }
  });

  return r;
}
