import { config } from '../config.js';
import { currentUser } from './auth.js';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const tz = () => config.timezone;
export const fmtDateTime = (iso) => (iso ? new Intl.DateTimeFormat('en-IN', { timeZone: tz(), day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(iso)) : '');
export const fmtTime = (iso) => new Intl.DateTimeFormat('en-IN', { timeZone: tz(), hour: 'numeric', minute: '2-digit' }).format(new Date(iso));
export const dayKey = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: tz() }).format(new Date(d));

export function ago(iso) {
  if (!iso) return '';
  const s = Math.max(0, (Date.now() - Date.parse(iso)) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  if (s < 7 * 86400) return `${Math.floor(s / 86400)}d ago`;
  return new Intl.DateTimeFormat('en-IN', { timeZone: tz(), day: 'numeric', month: 'short' }).format(new Date(iso));
}

export function initials(name) {
  const parts = String(name || '?').replace(/[^\p{L}\s]/gu, '').trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '?') + (parts[1]?.[0] ?? '')).toUpperCase();
}
const AVATAR_TONES = ['#2b2b30', '#4a3f3a', '#3b4250', '#46403a', '#3a4a43', '#4b3b47'];
export const avatar = (name, seed, size = '') => {
  let h = 0;
  for (const ch of String(seed)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return `<span class="avatar ${size}" style="background:${AVATAR_TONES[h % AVATAR_TONES.length]}" aria-hidden="true">${esc(initials(name))}</span>`;
};

// Lucide-style line icons (24-grid, 2px stroke).
const P = {
  dashboard: '<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>',
  phone: '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.8 19.8 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.12 4.18 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.9.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z"/>',
  chat: '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
  pause: '<rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/>',
  play: '<path d="M6 3.5v17a1 1 0 0 0 1.5.86l14-8.5a1 1 0 0 0 0-1.72l-14-8.5A1 1 0 0 0 6 3.5z"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  spark: '<path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/>',
  calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/><path d="m9 16 2 2 4-4"/>',
  alert: '<path d="M10.3 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.7 3.86a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>',
  trophy: '<path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6M18 9h1.5a2.5 2.5 0 0 0 0-5H18M4 22h16M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5M21 12H9"/>',
  back: '<path d="m15 18-6-6 6-6"/>',
  send: '<path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/>',
  megaphone: '<path d="m3 11 18-5v12L3 14v-3z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/>',
  file: '<path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z"/><path d="M14 2v6h6"/>',
  mic: '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M19 10v1a7 7 0 0 1-14 0v-1M12 19v3"/>',
  bot: '<rect x="3" y="11" width="18" height="10" rx="2"/><circle cx="12" cy="5" r="2"/><path d="M12 7v4M8 16h.01M16 16h.01"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
  gym: '<path d="M6.5 6.5v11M17.5 6.5v11M3 9.5v5M21 9.5v5M6.5 12h11"/>',
  key: '<circle cx="7.5" cy="15.5" r="4.5"/><path d="m21 2-9.6 9.6M15.5 7.5l3 3L22 7l-3-3"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m17 8-5-5-5 5"/><path d="M12 3v12"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  note: '<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
  checks: '<path d="m1.5 12.5 4.5 4.5 9.5-10"/><path d="m11 16.5.5.5 9.5-10"/>',
  info: '<circle cx="12" cy="12" r="9.5"/><path d="M12 16v-5M12 7.5h.01"/>',
  more: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
  home: '<path d="m3 10.5 9-7.5 9 7.5V20a1.5 1.5 0 0 1-1.5 1.5H15v-7H9v7H4.5A1.5 1.5 0 0 1 3 20Z"/>',
};
// Filled brand glyph (WhatsApp, for "open this chat in WhatsApp" buttons).
const FILLED = {
  whatsapp: '<path d="M17.47 14.38c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.16-.17.2-.35.22-.64.08-.3-.15-1.26-.47-2.39-1.48-.88-.79-1.48-1.76-1.65-2.06-.17-.3-.02-.46.13-.6.13-.14.3-.35.45-.52.15-.18.2-.3.3-.5.1-.2.05-.37-.03-.52-.07-.15-.67-1.61-.92-2.2-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.21 3.07c.15.2 2.1 3.2 5.08 4.49.71.3 1.26.49 1.7.63.71.22 1.36.19 1.87.12.57-.09 1.76-.72 2-1.41.25-.7.25-1.29.18-1.41-.08-.13-.27-.2-.57-.35M12.05 21.79h-.01a9.87 9.87 0 0 1-5.03-1.38l-.36-.21-3.74.98 1-3.65-.24-.37a9.86 9.86 0 0 1-1.51-5.26c0-5.45 4.44-9.88 9.89-9.88 2.64 0 5.12 1.03 6.99 2.9a9.83 9.83 0 0 1 2.89 7c0 5.45-4.44 9.88-9.88 9.88m8.41-18.3A11.82 11.82 0 0 0 12.05 0C5.5 0 .16 5.34.16 11.89c0 2.1.55 4.14 1.59 5.95L.06 24l6.3-1.65a11.88 11.88 0 0 0 5.68 1.45h.01c6.55 0 11.89-5.34 11.89-11.89 0-3.18-1.24-6.17-3.48-8.41Z"/>',
};
export const icon = (name, cls = '') => (FILLED[name]
  ? `<svg class="ic ${cls}" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${FILLED[name]}</svg>`
  : `<svg class="ic ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name] ?? ''}</svg>`);

/** WhatsApp-style ticks for a message we sent: ✓ sent, ✓✓ delivered, blue ✓✓ read, ! failed. */
export function ticks(m) {
  if (m.role === 'user') return '';
  if (m.failed || m.status === 'failed') return '<span class="tk fail" title="Not delivered">!</span>';
  if (m.status === 'read') return `<span title="Read">${icon('checks', 'tk read')}</span>`;
  if (m.status === 'delivered') return `<span title="Delivered">${icon('checks', 'tk')}</span>`;
  return `<span title="Sent">${icon('check', 'tk')}</span>`;
}

/** Status pill: colour is never alone, always icon dot + words. */
const SHORT = { 'Needs call (handed to staff)': 'Needs a call', 'Trial / visit booked': 'Trial booked' };
export function statusPill(c, statusText) {
  statusText = SHORT[statusText] ?? statusText;
  const tone = c.lead.stage === 'joined' ? 'good-strong'
    : c.paused ? 'critical'
      : c.optedOut || c.lead.stage === 'not_interested' ? 'muted'
        : c.lead.stage === 'trial_booked' ? 'good'
          : c.lead.stage === 'interested' ? 'info'
            : c.lead.stage === 'new' ? 'new' : 'neutral';
  return `<span class="pill ${tone}"><i></i>${esc(statusText)}</span>`;
}

const CSS = `
:root{
  --ink:#0f0f10;--ink-2:#3a3a3f;--muted:#6f6f78;--faint:#9a9aa3;--line:#ebebee;--line-2:#dcdce1;
  --bg:#f5f5f6;--surface:#fff;--brand:#e11d2e;--brand-ink:#b3121f;--brand-soft:#fdecee;
  --good:#16794a;--good-soft:#e5f5ec;--info:#1f4fb8;--info-soft:#e9effc;--warn:#8a5a00;--warn-soft:#fff4dc;
  --radius:14px;--shadow:0 1px 2px rgba(16,16,20,.04),0 4px 16px rgba(16,16,20,.04);
  --side:248px;
}
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--bg);color:var(--ink);font:14.5px/1.5 -apple-system,BlinkMacSystemFont,"SF Pro Text","Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;-webkit-font-smoothing:antialiased}
a{color:inherit;text-decoration:none}
button,input,select,textarea{font:inherit;color:inherit}
.ic{width:18px;height:18px;flex:none}
.num{font-variant-numeric:tabular-nums}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
[hidden]{display:none!important}

/* shell */
.side{position:fixed;inset:0 auto 0 0;width:var(--side);background:var(--ink);color:#d8d8dd;display:flex;flex-direction:column;padding:22px 14px;z-index:20}
.brand{display:flex;align-items:center;gap:10px;padding:2px 10px 22px}
.brand .mark{width:34px;height:34px;border-radius:10px;background:var(--brand);display:grid;place-items:center;color:#fff;font:800 15px/1 "Avenir Next Condensed","Arial Narrow",sans-serif;letter-spacing:.02em}
.brand b{display:block;color:#fff;font:800 15px/1.1 "Avenir Next Condensed","Arial Narrow",sans-serif;letter-spacing:.08em}
.brand small{display:block;color:#8d8d96;font-size:11.5px;letter-spacing:.04em}
.brand .mark.logo{background:none;object-fit:cover;border-radius:50%;box-shadow:0 0 0 2px rgba(255,199,44,.35)}
.brand b em{font-style:normal;color:#ffc72c}
.nav{display:flex;flex-direction:column;gap:2px}
.nav a{display:flex;align-items:center;gap:11px;padding:9px 11px;border-radius:9px;color:#c4c4cb;font-weight:500}
.nav a:hover{background:#1c1c1f;color:#fff}
.nav a.on{background:#232327;color:#fff}
.nav a.on .ic{color:var(--brand)}
.nav .count{margin-left:auto;background:var(--brand);color:#fff;font-size:11.5px;font-weight:700;border-radius:99px;padding:1px 7px;min-width:20px;text-align:center}
.nav .count.quiet{background:#2c2c31;color:#c4c4cb}
.nav-label{font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:#6c6c75;padding:18px 11px 6px}
.side-foot{margin-top:auto;border-top:1px solid #222226;padding:14px 8px 0;display:flex;flex-direction:column;gap:10px}
.botstate{display:flex;align-items:center;gap:9px;font-size:12.5px;color:#a9a9b1}
.botstate .dot{width:8px;height:8px;border-radius:50%;background:#2fbf71;box-shadow:0 0 0 3px rgba(47,191,113,.18)}
.botstate .dot.test{background:#f0b429;box-shadow:0 0 0 3px rgba(240,180,41,.18)}
.botstate b{color:#fff;font-weight:600;display:block}
.me{display:flex;align-items:center;gap:10px;min-width:0}
.me .avatar{width:34px;height:34px;font-size:12px;box-shadow:0 0 0 2px #26262b}
.me-who{flex:1;min-width:0;line-height:1.25}
.me-who b{display:block;color:#fff;font-weight:600;font-size:13.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.me-who small{display:block;color:#8d8d96;font-size:11.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.me form{margin:0}
.me form button{all:unset;cursor:pointer;display:grid;place-items:center;width:32px;height:32px;border-radius:8px;color:#8d8d96}
.me form button:hover{background:#1c1c1f;color:#fff}
.me form .ic{width:17px;height:17px}
.nav .live-dot{margin-left:auto;display:flex;align-items:center;gap:6px;font-size:11.5px;color:#8d8d96;font-weight:500}
.nav .live-dot i{width:7px;height:7px;border-radius:50%;background:#2fbf71;box-shadow:0 0 0 3px rgba(47,191,113,.16)}
.nav .live-dot i.test{background:#f0b429;box-shadow:0 0 0 3px rgba(240,180,41,.16)}
.main{margin-left:var(--side);min-height:100vh;padding:28px 32px 48px}
.topbar{display:none}

/* page header */
.ph{display:flex;align-items:flex-end;justify-content:space-between;gap:16px;flex-wrap:wrap;margin-bottom:22px}
.ph h1{margin:0;font-size:26px;line-height:1.15;letter-spacing:-.02em}
.ph p{margin:4px 0 0;color:var(--muted)}
.ph .actions{display:flex;gap:8px;flex-wrap:wrap}

.btn{display:inline-flex;align-items:center;gap:8px;height:38px;padding:0 15px;border-radius:10px;border:1px solid var(--line-2);background:var(--surface);font-weight:600;font-size:13.5px;cursor:pointer;white-space:nowrap;transition:background .15s,border-color .15s,transform .05s}
.btn:hover{background:#f7f7f8;border-color:#cfcfd5}
.btn:active{transform:translateY(1px)}
.btn.dark{background:var(--ink);border-color:var(--ink);color:#fff}.btn.dark:hover{background:#26262a}
.btn.red{background:var(--brand);border-color:var(--brand);color:#fff}.btn.red:hover{background:var(--brand-ink)}
.btn.green{background:#1f8f55;border-color:#1f8f55;color:#fff}.btn.green:hover{background:#18784a}
.btn .ic{width:16px;height:16px}
.btn.icon{width:38px;padding:0;justify-content:center}
.btn.wa{background:#25d366;border-color:#25d366;color:#fff}.btn.wa:hover{background:#1ebe5a}
.qa{display:flex;gap:8px;justify-content:flex-end}
.qa a{width:34px;height:34px;border-radius:50%;display:grid;place-items:center;background:#f2f2f4;color:var(--ink-2);transition:transform .08s,background .15s}
.qa a:hover{background:#e7e7ea}.qa a:active{transform:scale(.92)}
.qa a.wa{background:#25d366;color:#fff}.qa a.wa:hover{background:#1ebe5a}
.qa .ic{width:17px;height:17px}
.last-line{display:flex;align-items:center;gap:3px;min-width:0}
.last-line .tk{width:16px;height:16px;flex:none;color:#8696a0}.last-line .tk.read{color:#53bdeb}
.last-line .txt{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tabbar,.sheet,.m-chat-h{display:none}

.card{background:var(--surface);border:1px solid var(--line);border-radius:var(--radius);box-shadow:var(--shadow)}
.card-h{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:16px 18px 0}
.card-h h2{margin:0;font-size:14.5px;font-weight:650;letter-spacing:-.005em}
.card-h small{color:var(--muted);font-size:12.5px}
.card-b{padding:14px 18px 18px}

/* KPIs */
.kpis{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:14px;margin-bottom:14px}
.kpi{padding:16px 18px;display:flex;flex-direction:column;gap:10px;position:relative}
.kpi .k-top{display:flex;align-items:center;justify-content:space-between;color:var(--muted);font-size:12.5px;font-weight:550}
.kpi .k-ic{width:30px;height:30px;border-radius:9px;display:grid;place-items:center;background:#f2f2f4;color:var(--ink-2)}
.kpi .k-ic .ic{width:16px;height:16px}
.kpi .k-val{font-size:30px;font-weight:700;letter-spacing:-.03em;line-height:1}
.kpi .k-sub{font-size:12.5px;color:var(--muted)}
.kpi.alert .k-ic{background:var(--brand-soft);color:var(--brand)}
.kpi.alert .k-val{color:var(--brand-ink)}
a.kpi:hover{border-color:var(--line-2)}

.grid2{display:grid;grid-template-columns:minmax(0,1.75fr) minmax(0,1fr);gap:14px;margin-bottom:14px}

/* chart */
.chart{position:relative}
.chart svg{display:block;width:100%;height:auto;overflow:visible}
.chart .grid line{stroke:var(--line);stroke-width:1}
.chart .axis text{fill:var(--faint);font-size:11px}
.chart .bar{fill:#d4d4da}
.chart .bar.today{fill:var(--ink)}
.chart .hit{fill:transparent;cursor:default}
.chart .hit:hover+.bar,.chart g.col:hover .bar{fill:#a9a9b2}
.chart g.col:hover .bar.today{fill:#333}
.chart .lbl{fill:var(--ink);font-size:11.5px;font-weight:650}
.tip{position:absolute;pointer-events:none;background:var(--ink);color:#fff;font-size:12.5px;padding:7px 10px;border-radius:8px;white-space:nowrap;transform:translate(-50%,-115%);opacity:0;transition:opacity .1s;box-shadow:0 6px 20px rgba(0,0,0,.18)}
.tip b{font-size:14px}
.tip.on{opacity:1}
details.tableview{margin-top:8px;font-size:12.5px;color:var(--muted)}
details.tableview summary{cursor:pointer;width:max-content}
details.tableview table{margin-top:8px;border-collapse:collapse}
details.tableview td,details.tableview th{padding:3px 14px 3px 0;text-align:left;font-weight:400}

/* pipeline */
.pipe{display:flex;flex-direction:column;gap:11px}
.pipe a{display:grid;grid-template-columns:118px 1fr 34px;align-items:center;gap:10px;font-size:13px;border-radius:8px}
.pipe a:hover .track span{background:var(--ink)}
.pipe .track{height:10px;border-radius:99px;background:#f1f1f3;overflow:hidden}
.pipe .track span{display:block;height:100%;border-radius:99px;background:#4b4b52;min-width:2px;transition:background .15s}
.pipe .n{text-align:right;font-weight:650}
.pipe-foot{display:flex;gap:18px;border-top:1px solid var(--line);margin-top:16px;padding-top:14px}
.pipe-foot div{font-size:12.5px;color:var(--muted)}
.pipe-foot b{display:block;color:var(--ink);font-size:18px;letter-spacing:-.02em}

/* toolbar + table */
.toolbar{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:14px 16px;border-bottom:1px solid var(--line)}
.tabs{display:flex;gap:4px;flex-wrap:wrap}
.tab{border:0;background:transparent;padding:7px 11px;border-radius:8px;font-weight:600;font-size:13px;color:var(--muted);cursor:pointer;display:inline-flex;gap:7px;align-items:center}
.tab:hover{background:#f3f3f5;color:var(--ink)}
.tab.on{background:var(--ink);color:#fff}
.tab .c{font-size:11.5px;background:#ececef;color:var(--ink-2);padding:0 6px;border-radius:99px;font-weight:700}
.tab.on .c{background:#2e2e33;color:#fff}
.tab.hot .c{background:var(--brand);color:#fff}
.search{position:relative;flex:0 1 280px}
.search .ic{position:absolute;left:11px;top:50%;transform:translateY(-50%);color:var(--faint);width:16px;height:16px}
.search input{width:100%;height:38px;border:1px solid var(--line-2);border-radius:10px;padding:0 12px 0 34px;background:#fbfbfc;outline:none}
.search input:focus{border-color:var(--ink);background:#fff;box-shadow:0 0 0 3px rgba(15,15,16,.07)}
.tbl{width:100%;border-collapse:collapse}
.tbl th{font-size:11.5px;letter-spacing:.06em;text-transform:uppercase;color:var(--faint);font-weight:600;text-align:left;padding:11px 16px;border-bottom:1px solid var(--line);white-space:nowrap}
.tbl td{padding:12px 16px;border-bottom:1px solid var(--line);vertical-align:middle}
.tbl tr:last-child td{border-bottom:0}
.tbl tbody tr{cursor:pointer;transition:background .1s}
.tbl tbody tr:hover{background:#fafafb}
.who{display:flex;align-items:center;gap:12px;min-width:200px}
.who b{display:block;font-weight:620;line-height:1.25}
.who small{color:var(--muted);font-size:12.5px}
.avatar{width:36px;height:36px;border-radius:50%;display:grid;place-items:center;color:#fff;font-size:12.5px;font-weight:700;letter-spacing:.02em;flex:none}
.avatar.lg{width:56px;height:56px;font-size:18px}
.flag{width:7px;height:7px;border-radius:50%;background:var(--brand);display:inline-block;margin-left:6px;vertical-align:middle}
.interest{display:flex;flex-direction:column;align-items:flex-start;gap:3px}
.interest small{color:var(--muted);font-size:12.5px;padding-left:2px}
.chip{display:inline-block;padding:2px 9px;border-radius:7px;background:#f2f2f4;font-size:12.5px;font-weight:550;color:var(--ink-2);white-space:nowrap}
.src{display:flex;align-items:center;gap:6px;font-size:13px;color:var(--ink-2);white-space:nowrap}
.src .ic{width:15px;height:15px;color:var(--faint)}
.src.ad .ic{color:var(--brand)}
.tbl td.c-visit{white-space:nowrap;font-size:13.5px}
.last{color:var(--muted);font-size:13px;max-width:220px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.when{color:var(--muted);font-size:12.5px;white-space:nowrap}
.pill{display:inline-flex;align-items:center;gap:6px;padding:3px 10px 3px 8px;border-radius:99px;font-size:12px;font-weight:650;white-space:nowrap;background:#f0f0f2;color:var(--ink-2)}
.pill i{width:6px;height:6px;border-radius:50%;background:currentColor}
.pill.critical{background:var(--brand-soft);color:var(--brand-ink)}
.pill.good{background:var(--good-soft);color:var(--good)}
.pill.good-strong{background:var(--good);color:#fff}
.pill.info{background:var(--info-soft);color:var(--info)}
.pill.new{background:#fff;color:var(--ink);box-shadow:inset 0 0 0 1.5px var(--ink)}
.pill.muted{background:#f2f2f4;color:var(--faint)}
.empty{padding:56px 20px;text-align:center;color:var(--muted)}
.empty .ic{width:34px;height:34px;color:var(--line-2);margin-bottom:8px}
.empty b{display:block;color:var(--ink);font-size:15px;margin-bottom:4px}

/* lead page */
.back{display:inline-flex;align-items:center;gap:4px;color:var(--muted);font-weight:550;font-size:13.5px;margin-bottom:14px}
.back:hover{color:var(--ink)}
.lead-h{display:flex;align-items:center;gap:16px;flex-wrap:wrap;margin-bottom:20px}
.lead-h h1{margin:0;font-size:24px;letter-spacing:-.02em;line-height:1.2}
.lead-h .meta{display:flex;align-items:center;gap:10px;flex-wrap:wrap;color:var(--muted);font-size:13.5px;margin-top:4px}
.lead-h .actions{margin-left:auto;display:flex;gap:8px;flex-wrap:wrap}
.lead-grid{display:grid;grid-template-columns:340px minmax(0,1fr);gap:16px;align-items:start}
.facts{display:grid;grid-template-columns:1fr 1fr;gap:14px 16px}
.facts div small{display:block;color:var(--faint);font-size:11.5px;text-transform:uppercase;letter-spacing:.06em;font-weight:600;margin-bottom:2px}
.facts div span{font-weight:550;word-break:break-word}
.facts .full{grid-column:1/-1}
.facts .dim{color:var(--faint);font-weight:400}
.side-stack{display:flex;flex-direction:column;gap:16px;position:sticky;top:20px}
label.f{display:block;font-size:12.5px;font-weight:600;color:var(--ink-2);margin:0 0 6px}
select.in,textarea.in{width:100%;border:1px solid var(--line-2);border-radius:10px;padding:9px 11px;background:#fff;outline:none}
select.in{height:40px;padding:0 10px}
select.in:focus,textarea.in:focus{border-color:var(--ink);box-shadow:0 0 0 3px rgba(15,15,16,.07)}
textarea.in{min-height:84px;resize:vertical}
.check{display:flex;align-items:center;gap:8px;font-size:13.5px;margin:12px 0 14px;cursor:pointer}
.check input{width:16px;height:16px;accent-color:var(--ink)}
.banner{display:flex;gap:10px;align-items:flex-start;padding:12px 14px;border-radius:12px;font-size:13.5px;margin-bottom:16px}
.banner .ic{margin-top:1px}
.banner.paused{background:var(--warn-soft);color:#6b4600}
.banner.paused b{color:#4d3300}
.banner form{margin-left:auto}

/* chat */
.chatcard{display:flex;flex-direction:column;height:calc(100vh - 210px);min-height:520px;overflow:hidden}
.chat-h{display:flex;align-items:center;gap:10px;padding:12px 16px;border-bottom:1px solid var(--line);font-size:13px;color:var(--muted)}
.chat-h b{color:var(--ink);font-size:14px}
.chat-h .live{margin-left:auto;display:flex;align-items:center;gap:6px;font-size:12px}
.chat-h .live i{width:7px;height:7px;border-radius:50%;background:#2fbf71}
.chat{flex:1;overflow-y:auto;padding:18px 20px;display:flex;flex-direction:column;gap:6px;background:#efeae2 radial-gradient(rgba(0,0,0,.035) 1px,transparent 1.2px) 0 0/16px 16px}
.day{align-self:center;background:rgba(255,255,255,.85);color:var(--ink-2);font-size:11.5px;font-weight:600;padding:3px 10px;border-radius:7px;margin:10px 0 6px;box-shadow:0 1px 1px rgba(0,0,0,.05)}
.msg{overflow-wrap:anywhere;max-width:min(78%,560px);padding:7px 10px 5px;border-radius:10px;box-shadow:0 1px 1px rgba(0,0,0,.07);white-space:pre-wrap;word-wrap:break-word;font-size:14px;line-height:1.42;position:relative}
.msg .t{display:flex;justify-content:flex-end;align-items:center;gap:4px;font-size:10.5px;color:#7a8a80;margin-top:2px;white-space:nowrap}
.msg .t .tk{width:16px;height:16px;color:#8696a0;stroke-width:2.2}
.msg .t .tk.read{color:#53bdeb}
.msg .t .tk.fail{display:inline-grid;place-items:center;width:14px;height:14px;border-radius:50%;background:var(--brand);color:#fff;font-size:10px;font-weight:800}
.msg.user{align-self:flex-start;background:#fff;border-top-left-radius:3px}
.msg.bot,.msg.staff{align-self:flex-end;background:#d9fdd3;border-top-right-radius:3px}
.msg.staff{background:#d3ecfd}
.msg .who-tag{display:flex;align-items:center;gap:4px;font-size:11px;font-weight:700;color:#3d7a52;margin-bottom:2px}
.msg.staff .who-tag{color:#2a6496}
.msg .who-tag .ic{width:12px;height:12px}
.msg.failed{box-shadow:inset 0 0 0 1.5px var(--brand)}
.msg .err{color:var(--brand-ink);font-size:11.5px;font-weight:600;margin-top:3px}
.doc{display:flex;align-items:center;gap:10px;background:rgba(0,0,0,.05);border-radius:8px;padding:9px 11px;margin:2px 0}
.doc .ic{width:28px;height:28px;color:var(--brand)}
.doc b{display:block;font-size:13px}.doc small{color:var(--muted);font-size:11.5px}
.media-tag{display:inline-flex;align-items:center;gap:5px;font-size:12px;color:var(--muted);font-weight:600}
.media-tag .ic{width:14px;height:14px}
.composer{border-top:1px solid var(--line);padding:12px;display:flex;gap:10px;align-items:flex-end;background:#fff}
.composer textarea{flex:1;border:1px solid var(--line-2);border-radius:12px;padding:10px 12px;min-height:44px;max-height:160px;resize:none;outline:none;line-height:1.4}
.composer textarea:focus{border-color:var(--ink)}
.composer .btn{height:44px}
.composer .btn.send{background:#00a884;border-color:#00a884;color:#fff}.composer .btn.send:hover{background:#008f72}
.composer-note{padding:14px 16px;border-top:1px solid var(--line);font-size:13px;color:var(--muted);background:#fbfbfc;display:flex;gap:8px;align-items:flex-start}
.hint{font-size:11.5px;color:var(--faint);padding:0 14px 10px;background:#fff}

/* toast */
.toast{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);background:var(--ink);color:#fff;padding:11px 16px;border-radius:12px;font-weight:600;font-size:13.5px;display:flex;gap:8px;align-items:center;box-shadow:0 10px 30px rgba(0,0,0,.25);animation:toast 3.2s forwards;z-index:50}
.toast .ic{color:#4ade80}
@keyframes toast{0%{opacity:0;transform:translate(-50%,8px)}8%,85%{opacity:1;transform:translate(-50%,0)}100%{opacity:0;transform:translate(-50%,8px)}}

/* login */
.login{min-height:100vh;display:grid;place-items:center;background:var(--ink) radial-gradient(ellipse 80% 60% at 85% -10%,rgba(225,29,46,.55),transparent 60%);padding:24px}
.login .box{width:100%;max-width:380px;background:#fff;border-radius:20px;padding:32px 28px;box-shadow:0 30px 80px rgba(0,0,0,.45)}
.login .brand{padding:0 0 22px}
.login .brand b{color:var(--ink)}
.login h1{font-size:21px;margin:0 0 4px;letter-spacing:-.02em}
.login p{margin:0 0 22px;color:var(--muted);font-size:13.5px}
.login input{width:100%;height:44px;border:1px solid var(--line-2);border-radius:11px;padding:0 13px;margin-bottom:14px;outline:none;background:#fbfbfc}
.login input:focus{border-color:var(--ink);background:#fff;box-shadow:0 0 0 3px rgba(15,15,16,.07)}
.login .btn{width:100%;height:46px;justify-content:center;font-size:14.5px}
.login .err{background:var(--brand-soft);color:var(--brand-ink);font-size:13px;font-weight:600;padding:9px 12px;border-radius:10px;margin-bottom:14px}

/* setup + gym details */
.hero{display:flex;align-items:center;gap:18px;padding:20px 22px;margin-bottom:18px}
.hero .big{width:52px;height:52px;border-radius:14px;display:grid;place-items:center;background:var(--ink);color:#fff;flex:none}
.hero .big .ic{width:24px;height:24px}
.hero.ok .big{background:var(--good)}
.hero h2{margin:0;font-size:19px;letter-spacing:-.01em}
.hero p{margin:3px 0 0;color:var(--muted)}
.hero .prog{margin-left:auto;display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end}
.prog span{display:inline-flex;align-items:center;gap:6px;height:28px;padding:0 10px;border-radius:99px;font-size:12px;font-weight:650;background:#f0f0f2;color:var(--ink-2)}
.prog span.ok{background:var(--good-soft);color:var(--good)}
.prog span.need{background:var(--brand-soft);color:var(--brand-ink)}
.prog .ic{width:13px;height:13px}
.step{margin-bottom:14px;scroll-margin-top:16px}
.step-h{display:flex;align-items:center;gap:14px;padding:16px 18px}
.step-n{width:30px;height:30px;border-radius:50%;display:grid;place-items:center;font-weight:750;font-size:13px;background:#f0f0f2;color:var(--ink-2);flex:none}
.step.done .step-n{background:var(--good);color:#fff}
.step.todo.req .step-n{background:var(--brand);color:#fff}
.step-n .ic{width:15px;height:15px}
.step-h h2{margin:0;font-size:15px;letter-spacing:-.005em}
.step-h p{margin:2px 0 0;color:var(--muted);font-size:13px}
.step-h .tag{margin-left:auto}
.step-b{padding:0 18px 18px 62px}
.fgrid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px 16px;margin:4px 0 14px}
.fgrid .wide{grid-column:1/-1}
.fi{width:100%;height:40px;border:1px solid var(--line-2);border-radius:10px;padding:0 11px;background:#fff;outline:none;font:inherit}
.fi:focus{border-color:var(--ink);box-shadow:0 0 0 3px rgba(15,15,16,.07)}
textarea.fi{height:auto;min-height:96px;padding:9px 11px;resize:vertical;line-height:1.5}
.fi::placeholder{color:#a9a9b2}
.help{display:block;color:var(--muted);font-size:12px;margin-top:5px}
.res{list-style:none;margin:0 0 16px;padding:0;border:1px solid var(--line);border-radius:12px;overflow:hidden}
.res li{display:grid;grid-template-columns:22px 1fr;gap:4px 10px;padding:11px 14px;border-top:1px solid var(--line);font-size:13.5px}
.res li:first-child{border-top:0}
.res .ic{width:18px;height:18px;margin-top:1px}
.res .ok .ic{color:var(--good)}.res .warn .ic{color:var(--warn)}.res .fail .ic{color:var(--brand)}
.res b{font-weight:650}
.res .fix{grid-column:2;color:var(--ink-2);background:#f7f7f8;border-radius:8px;padding:7px 10px;font-size:12.5px}
.kv{display:grid;grid-template-columns:max-content 1fr;gap:6px 16px;font-size:13px;margin:0 0 14px}
.kv dt{color:var(--muted)}.kv dd{margin:0;font-weight:600;word-break:break-all}
.copy{display:flex;gap:8px;align-items:center}
.copy code{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;background:#f4f4f6;border:1px solid var(--line);border-radius:8px;padding:7px 10px;font-size:12.5px}
.copy button{height:32px;padding:0 10px}
details.how{margin-top:12px;border-top:1px solid var(--line);padding-top:10px}
details.how summary{cursor:pointer;font-weight:600;font-size:13px;color:var(--ink-2)}
details.how ol{margin:10px 0 0;padding-left:20px;color:var(--ink-2);font-size:13px;line-height:1.65}
.note{display:flex;gap:10px;align-items:flex-start;border-radius:12px;padding:11px 14px;font-size:13px;margin:0 0 14px}
.note .ic{width:17px;height:17px;flex:none;margin-top:1px}
.note.bad{background:var(--brand-soft);color:var(--brand-ink)}.note.good{background:var(--good-soft);color:var(--good)}.note.warn{background:var(--warn-soft);color:var(--warn)}
.gform section{margin-bottom:14px}
.gform .card-b{padding-top:12px}
.savebar{position:sticky;bottom:0;display:flex;gap:10px;align-items:center;justify-content:flex-end;padding:12px 0;background:linear-gradient(transparent,var(--bg) 35%)}
.setup-banner{display:flex;align-items:center;gap:12px;background:var(--ink);color:#fff;border-radius:var(--radius);padding:14px 18px;margin-bottom:18px}
.setup-banner .ic{width:20px;height:20px;color:#ff8a94;flex:none}
.setup-banner a{margin-left:auto;background:#fff;color:var(--ink);border-color:#fff}
@media (max-width:860px){.step-b{padding-left:18px}.fgrid{grid-template-columns:1fr}.hero{flex-wrap:wrap}.hero .prog{margin-left:0;justify-content:flex-start}.setup-banner{flex-wrap:wrap}.setup-banner a{margin-left:0}}

/* responsive */
@media (max-width:1360px){.col-last{display:none}}
@media (max-width:1200px){.kpis{grid-template-columns:repeat(3,minmax(0,1fr))}.grid2{grid-template-columns:1fr}.col-last{display:none}}
@media (max-width:1000px){.lead-grid{grid-template-columns:1fr}.side-stack{position:static}.chatcard{height:70vh}}
@media (max-width:860px){
  /* App-style shell: top bar under the notch, tab bar above the home indicator. */
  .side{display:none}
  .main{margin-left:0;padding:16px max(14px,env(safe-area-inset-right)) calc(92px + env(safe-area-inset-bottom)) max(14px,env(safe-area-inset-left))}
  .topbar{display:flex;align-items:center;gap:12px;margin:-16px calc(-1 * max(14px,env(safe-area-inset-right))) 16px calc(-1 * max(14px,env(safe-area-inset-left)));padding:calc(10px + env(safe-area-inset-top)) max(14px,env(safe-area-inset-right)) 10px max(14px,env(safe-area-inset-left));background:var(--ink);color:#fff;position:sticky;top:0;z-index:15}
  .topbar button{display:none}
  .topbar .brand{padding:0}.topbar .brand .mark{width:30px;height:30px;font-size:13px}
  .topbar .tb-state{margin-left:auto;display:flex;align-items:center;gap:6px;font-size:12px;color:#b9b9c1}
  .topbar .tb-state i{width:7px;height:7px;border-radius:50%;background:#2fbf71;box-shadow:0 0 0 3px rgba(47,191,113,.2)}
  .topbar .tb-state i.test{background:#f0b429;box-shadow:0 0 0 3px rgba(240,180,41,.2)}
  .tabbar{display:flex;position:fixed;left:0;right:0;bottom:0;z-index:30;background:rgba(255,255,255,.94);-webkit-backdrop-filter:saturate(180%) blur(18px);backdrop-filter:saturate(180%) blur(18px);border-top:1px solid rgba(0,0,0,.08);padding:4px max(6px,env(safe-area-inset-right)) calc(4px + env(safe-area-inset-bottom)) max(6px,env(safe-area-inset-left))}
  .tabbar a,.tabbar button{all:unset;flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;min-height:52px;font-size:10.5px;font-weight:600;color:#7a7a83;position:relative;cursor:pointer;-webkit-tap-highlight-color:transparent}
  .tabbar .ic{width:24px;height:24px;stroke-width:1.9}
  .tabbar .on{color:var(--ink)}.tabbar .on .ic{color:var(--brand);stroke-width:2.3}
  .tabbar a:active .ic,.tabbar button:active .ic{transform:scale(.88)}
  .tabbar .badge{position:absolute;top:3px;left:calc(50% + 5px);min-width:18px;height:18px;padding:0 5px;border-radius:9px;background:var(--brand);color:#fff;font-size:10.5px;font-weight:700;display:grid;place-items:center;box-shadow:0 0 0 2px #fff}
  .sheet{position:fixed;inset:0;z-index:40;display:none}
  body.more .sheet{display:block}
  .sheet .scrim{position:absolute;inset:0;background:rgba(10,10,12,.38);animation:fade .18s}
  .sheet .panel{position:absolute;left:0;right:0;bottom:0;background:#fff;border-radius:22px 22px 0 0;padding:6px max(12px,env(safe-area-inset-right)) calc(14px + env(safe-area-inset-bottom)) max(12px,env(safe-area-inset-left));box-shadow:0 -10px 40px rgba(0,0,0,.18);animation:sheetup .24s cubic-bezier(.2,.9,.3,1)}
  .sheet .grab{width:38px;height:5px;border-radius:3px;background:#d6d6db;margin:6px auto 12px}
  .sheet .s-me{display:flex;align-items:center;gap:12px;padding:4px 12px 14px;border-bottom:1px solid var(--line);margin-bottom:6px}
  .sheet .s-me b{display:block;font-size:15.5px}.sheet .s-me small{display:block;color:var(--muted);font-size:12.5px}
  .sheet .s-state{display:flex;align-items:center;gap:10px;padding:4px 12px 12px;font-size:13px;color:var(--muted)}
  .sheet .s-state i{width:8px;height:8px;border-radius:50%;background:#2fbf71}.sheet .s-state i.test{background:#f0b429}
  .sheet a,.sheet button{all:unset;box-sizing:border-box;display:flex;align-items:center;gap:14px;width:100%;padding:14px 12px;border-radius:14px;font-size:16px;font-weight:560;cursor:pointer}
  .sheet a:active,.sheet button:active{background:#f2f2f4}
  .sheet .ic{width:22px;height:22px;color:var(--ink-2)}
  .sheet .count{margin-left:auto;background:var(--brand);color:#fff;font-size:12px;font-weight:700;border-radius:99px;padding:1px 8px}
  .sheet form{margin:6px 0 0;border-top:1px solid var(--line);padding-top:6px}
  .sheet form button{color:var(--brand-ink)}.sheet form .ic{color:var(--brand-ink)}
  .toast{bottom:calc(84px + env(safe-area-inset-bottom))}
  .tabs{flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none;margin:0 -16px;padding:0 16px 2px}
  .tabs::-webkit-scrollbar{display:none}
  .tab{flex:none;height:34px;border-radius:99px;background:#f2f2f4}
  .search input{height:42px;font-size:16px;border-radius:12px}
  .kpis{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
  .kpi{padding:14px}.kpi .k-val{font-size:25px}
  .kpis>:last-child:nth-child(odd){grid-column:1/-1}
  /* Each bottom tab is its own screen: Home = overview, the others = just the list. */
  body.home-view #leads{display:none}
  body.list-view .kpis,body.list-view .grid2,body.list-view .ph .actions{display:none}
  body.list-view .ph{margin-bottom:14px}
  #leads{scroll-margin-top:calc(70px + env(safe-area-inset-top))}
  .chart svg text{font-size:20px!important}.chart .lbl{font-size:21px!important}
  .ph h1{font-size:22px}
  .search{flex:1 1 100%}
  .tbl thead{display:none}
  .tbl,.tbl tbody,.tbl tr,.tbl td{display:block;width:100%}
  /* Leads like a chat list: who + time, last message with ticks, status + quick actions. */
  .tbl tr{padding:12px 14px;border-bottom:1px solid var(--line);display:grid;grid-template-columns:minmax(0,1fr) auto;gap:4px 10px}
  .tbl tbody tr:active{background:#f6f6f7}
  .tbl td{padding:0;border:0}
  .tbl td.c-who{grid-column:1;grid-row:1}.tbl td.c-when{grid-column:2;grid-row:1;justify-self:end;align-self:start;padding-top:2px;width:auto;text-align:right}
  .tbl td.c-act{width:auto}
  .tbl td.c-last{display:block;grid-column:1/-1;grid-row:2;padding-left:48px}
  .tbl td.c-status{grid-column:1;grid-row:3;padding-left:48px;align-self:center}
  .tbl td.c-act{grid-column:2;grid-row:3}
  .tbl td.c-goal,.tbl td.c-src,.tbl td.c-visit{display:none}
  .col-last{display:block}
  .last{max-width:none;font-size:13.5px}
  .who{min-width:0}.who b{font-size:15.5px}
  .qa a{width:40px;height:40px}.qa .ic{width:19px;height:19px}
  .lead-h .actions{margin-left:0;width:100%}
  .msg{max-width:86%}

  /* Lead page = full-screen WhatsApp-style chat; details sit below it (ⓘ jumps there). */
  body.chat-page{background:#efeae2}
  body.chat-page .topbar,body.chat-page .tabbar,body.chat-page .back,body.chat-page .lead-h,body.chat-page .chat-h,body.chat-page .hint{display:none}
  body.chat-page .main{padding:0 0 env(safe-area-inset-bottom)}
  .m-chat-h{display:flex;align-items:center;gap:8px;position:sticky;top:0;z-index:20;background:var(--ink);color:#fff;padding:calc(8px + env(safe-area-inset-top)) max(8px,env(safe-area-inset-right)) 8px max(4px,env(safe-area-inset-left));min-height:58px}
  .m-chat-h a{display:grid;place-items:center;width:42px;height:42px;border-radius:50%;color:#fff;flex:none;-webkit-tap-highlight-color:transparent}
  .m-chat-h a:active{background:rgba(255,255,255,.12)}
  .m-chat-h .ic{width:22px;height:22px}
  .m-chat-h .avatar{width:38px;height:38px;box-shadow:0 0 0 1.5px rgba(255,255,255,.15)}
  .m-chat-h .mh-who{flex:1;min-width:0;line-height:1.2}
  .m-chat-h .mh-who b{display:block;font-size:16.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .m-chat-h .mh-who small{display:block;font-size:12px;color:#a8a8b0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .m-chat-h a.wa{color:#25d366}
  body.chat-page .banner.paused{margin:0;border-radius:0;padding:9px 14px;font-size:12.5px;white-space:nowrap;overflow:hidden}
  body.chat-page .banner.paused div{overflow:hidden;text-overflow:ellipsis}
  body.chat-page .lead-grid{display:flex;flex-direction:column;gap:0}
  body.chat-page .lead-grid>*{min-width:0;width:100%}
  body.chat-page .main{overflow-x:hidden}
  body.chat-page .chatcard{order:-1;border:0;border-radius:0;box-shadow:none;min-height:0;height:calc(100dvh - 58px - env(safe-area-inset-top) - env(safe-area-inset-bottom))}
  body.chat-page.paused-chat .chatcard{height:calc(100dvh - 58px - 38px - env(safe-area-inset-top) - env(safe-area-inset-bottom))}
  body.chat-page .chat{padding:12px 10px}
  body.chat-page .side-stack{padding:16px 14px 28px;background:var(--bg);scroll-margin-top:66px}
  body.chat-page .composer{background:#f0f2f5;border-top:0;padding:8px max(8px,env(safe-area-inset-right)) 8px max(8px,env(safe-area-inset-left));gap:8px}
  body.chat-page .composer textarea{border:0;border-radius:22px;padding:11px 16px;font-size:16px;min-height:44px;box-shadow:0 1px 1px rgba(0,0,0,.06)}
  body.chat-page .composer .btn.send{width:46px;height:46px;padding:0;border-radius:50%;justify-content:center}
  body.chat-page .composer .btn.send .lbl{display:none}
}
@keyframes sheetup{from{transform:translateY(100%)}to{transform:none}}
@keyframes fade{from{opacity:0}to{opacity:1}}
@media (prefers-reduced-motion:reduce){*{transition:none!important;animation:none!important}}
`;

const SCRIPT = `
document.querySelectorAll('[data-menu]').forEach(b=>b.addEventListener('click',()=>document.body.classList.toggle('menu')));
document.querySelectorAll('[data-more]').forEach(b=>b.addEventListener('click',()=>document.body.classList.toggle('more')));
addEventListener('keydown',e=>{if(e.key==='Escape')document.body.classList.remove('more');});
// Live: reload when a new message or lead arrives, unless the person is typing.
(function(){
  if(document.querySelector('[data-no-refresh]'))return; // forms with pasted keys: never reload under the person
  let v=null;
  const busy=()=>{const a=document.activeElement;return a&&(a.tagName==='TEXTAREA'||a.tagName==='INPUT'||a.tagName==='SELECT')&&a.value};
  setInterval(async()=>{
    try{const r=await fetch('/admin/api/version',{cache:'no-store'});if(!r.ok)return;const j=await r.json();
      if(v!==null&&j.v!==v&&!busy()){sessionStorage.setItem('bt-scroll',String(scrollY));location.reload();}v=j.v;}catch{}
  },8000);
  const y=sessionStorage.getItem('bt-scroll');if(y!==null){sessionStorage.removeItem('bt-scroll');scrollTo(0,+y);}
})();
`;

export function layout({ title, active = '', body, counts = {}, status = {}, toast = '', bodyClass = '' }) {
  const left = status.setupLeft ?? 0;
  // Sidebar foot: who is logged in (not the bot's status, which shows as a dot on Setup).
  const user = currentUser();
  const isMain = !user || user === config.admin.user;
  const shownName = isMain ? 'Admin' : user.split('@')[0];
  const profile = `<div class="me">${avatar(shownName, user || 'admin')}<span class="me-who"><b>${esc(shownName)}</b><small>${esc(isMain ? 'Body Temple Gym' : user)}</small></span><form method="post" action="/admin/logout"><button aria-label="Log out" title="Log out">${icon('logout')}</button></form></div>`;
  const tab = (href, keys, ic, label, count) => `<a href="${href}" data-keys="${keys.join(' ')}" class="${keys.includes(active) ? 'on' : ''}"${keys.includes(active) ? ' aria-current="page"' : ''}>${icon(ic)}${label}${count ? `<span class="badge">${count}</span>` : ''}</a>`;
  const nav = (href, key, ic, label, count, hot) => `<a href="${href}" class="${active === key ? 'on' : ''}">${icon(ic)}${label}${count ? `<span class="count${hot ? '' : ' quiet'}">${count}</span>` : ''}</a>`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="robots" content="noindex"><meta name="theme-color" content="#0f0f10">
<title>${esc(title)} · Body Temple</title>
<link rel="icon" href="/assets/img/logo.png" type="image/png">
<style>${CSS}</style></head><body class="${esc(bodyClass)}">
<aside class="side" aria-label="Main">
  <div class="brand"><img class="mark logo" src="/assets/img/logo.png" alt=""><span><b>BODY TEMPLE <em>GYM</em></b><small>Lead desk</small></span></div>
  <nav class="nav">
    ${nav('/admin', 'dashboard', 'dashboard', 'Dashboard')}
    <div class="nav-label">Leads</div>
    ${nav('/admin?tab=all#leads', 'all', 'users', 'All leads', counts.all)}
    ${nav('/admin?tab=call#leads', 'call', 'phone', 'Needs a call', counts.call, true)}
    ${nav('/admin?tab=new#leads', 'new', 'spark', 'New today', counts.today)}
    ${nav('/admin?tab=trial#leads', 'trial', 'calendar', 'Trials booked', counts.trial)}
    <div class="nav-label">Export</div>
    <a href="/admin/leads.xlsx">${icon('download')}Download Excel</a>
    <div class="nav-label">Bot</div>
    ${nav('/admin/setup', 'setup', 'settings', 'Setup', left ? `${left} left` : '', true).replace('</a>', left ? '</a>' : `<span class="live-dot" title="${status.live ? 'Bot is live' : 'Test mode'}"><i class="${status.live ? '' : 'test'}"></i>${status.live ? 'Live' : 'Test'}</span></a>`)}
    ${nav('/admin/gym', 'gym', 'gym', 'Gym details')}
    <a href="/" target="_blank" rel="noopener">${icon('spark')}Website ↗</a>
  </nav>
  <div class="side-foot">
    ${profile}
  </div>
</aside>
<main class="main">
  <div class="topbar"><div class="brand"><img class="mark logo" src="/assets/img/logo.png" alt=""><span><b style="color:#fff">BODY TEMPLE <em>GYM</em></b></span></div><span class="tb-state"><i class="${status.live ? '' : 'test'}"></i>${status.live ? 'Live' : 'Not live'}</span></div>
  ${body}
</main>
<nav class="tabbar" aria-label="Main">
  ${tab('/admin', ['dashboard'], 'home', 'Home')}
  ${tab('/admin?tab=all', ['all', 'new', 'interested', 'joined', 'lost'], 'users', 'Leads')}
  ${tab('/admin?tab=call', ['call'], 'phone', 'Calls', counts.call)}
  ${tab('/admin?tab=trial', ['trial'], 'calendar', 'Trials')}
  <button type="button" data-more class="${['setup', 'gym'].includes(active) ? 'on' : ''}" aria-label="More">${icon('more')}More${left ? `<span class="badge">${left}</span>` : ''}</button>
</nav>
<div class="sheet" role="dialog" aria-label="More"><div class="scrim" data-more></div><div class="panel">
  <div class="grab"></div>
  <div class="s-me">${avatar(shownName, user || 'admin')}<span><b>${esc(shownName)}</b><small>${esc(isMain ? 'Body Temple Gym' : user)}</small></span></div>
  <a href="/admin/leads.xlsx">${icon('download')}Download Excel</a>
  <a href="/admin/gym">${icon('gym')}Gym details</a>
  <a href="/admin/setup">${icon('settings')}Setup${left ? `<span class="count">${left} left</span>` : ''}</a>
  <a href="/" target="_blank" rel="noopener">${icon('spark')}Website ↗</a>
  <form method="post" action="/admin/logout"><button>${icon('logout')}Log out</button></form>
</div></div>
${toast ? `<div class="toast" role="status">${icon('check')}${esc(toast)}</div>` : ''}
<script>${SCRIPT}</script>
</body></html>`;
}

export const CSS_FOR_TESTS = CSS;
