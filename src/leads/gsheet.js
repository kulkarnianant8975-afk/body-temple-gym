import { GoogleAuth } from 'google-auth-library';
import { HEADERS, rowOf } from './columns.js';

const BASE = 'https://sheets.googleapis.com/v4/spreadsheets';

/** Column number → letter(s): 1 → A, 20 → T. */
const colLetter = (n) => (n <= 26 ? String.fromCharCode(64 + n) : colLetter(Math.floor((n - 1) / 26)) + colLetter(((n - 1) % 26) + 1));

/** Keeps one row per lead in a Google Sheet, matched on Lead ID in column A. */
export function createSheetSync({ sheetId, tab, keyFile, request }) {
  const auth = request ? null : new GoogleAuth({ keyFile, scopes: ['https://www.googleapis.com/auth/spreadsheets'] });
  const lastCol = colLetter(HEADERS.length);
  const range = (r) => encodeURIComponent(`'${tab}'!${r}`);
  let ready = false;

  async function api(method, url, data) {
    const opts = { url: `${BASE}/${sheetId}${url}`, method, data };
    const res = request ? await request(opts) : await (await auth.getClient()).request(opts);
    return res.data;
  }

  async function ensureTab() {
    if (ready) return;
    let first;
    try {
      first = await api('GET', `/values/${range('1:1')}`);
    } catch (err) {
      if (err.response?.status !== 400) throw err; // 400 = the tab doesn't exist yet
      await api('POST', ':batchUpdate', { requests: [{ addSheet: { properties: { title: tab } } }] });
      first = {};
    }
    if (!first.values?.[0]?.length) {
      await api('PUT', `/values/${range(`A1:${lastCol}1`)}?valueInputOption=RAW`, { values: [HEADERS] });
    }
    ready = true;
  }

  return {
    async upsert(conv) {
      await ensureTab();
      const ids = (await api('GET', `/values/${range('A:A')}`)).values ?? [];
      const index = ids.findIndex((r) => r[0] === conv.leadId);
      const values = [rowOf(conv).map((v) => String(v))];
      if (index >= 0) {
        const row = index + 1;
        await api('PUT', `/values/${range(`A${row}:${lastCol}${row}`)}?valueInputOption=RAW`, { values });
      } else {
        await api('POST', `/values/${range('A1')}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`, { values });
      }
    },
  };
}
