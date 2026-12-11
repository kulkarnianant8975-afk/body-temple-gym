// Google Sheet upsert against a fake Sheets API, and the CRM webhook against a local server.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bt-sync-'));
Object.assign(process.env, { NODE_ENV: 'test', ENV_FILE: path.join(tmp, 'none.env'), DATA_DIR: tmp });

const { createSheetSync } = await import('../src/leads/gsheet.js');
const { HEADERS } = await import('../src/leads/columns.js');
const { Store } = await import('../src/store.js');
const { createLeadSync } = await import('../src/leads/index.js');

function fakeSheets() {
  const state = { tabs: new Set(), rows: [], calls: [] };
  const rowNo = (range) => Number(decodeURIComponent(range).match(/!A(\d+)/)?.[1]);
  const request = async ({ url, method, data }) => {
    const u = decodeURIComponent(url.replace(/^.*\/spreadsheets\/sheet1/, ''));
    state.calls.push(`${method} ${u.split('?')[0]}`);
    if (u.startsWith(':batchUpdate')) { state.tabs.add(data.requests[0].addSheet.properties.title); return { data: {} }; }
    if (!state.tabs.has('Leads')) { const e = new Error('Unable to parse range'); e.response = { status: 400 }; throw e; }
    if (method === 'GET' && u.includes('!1:1')) return { data: state.rows[0] ? { values: [state.rows[0]] } : {} };
    if (method === 'GET' && u.includes('!A:A')) return { data: { values: state.rows.map((r) => [r[0]]) } };
    if (method === 'PUT') { state.rows[rowNo(u) - 1] = data.values[0]; return { data: {} }; }
    if (method === 'POST' && u.includes(':append')) { state.rows.push(data.values[0]); return { data: {} }; }
    throw new Error(`unexpected ${method} ${u}`);
  };
  return { state, request };
}

const conv = (store, phone, name) => {
  const c = store.create(phone, { profileName: name });
  store.addMessage(c, 'user', 'hi');
  return c;
};

test('Google Sheet: creates the tab and header, appends, then updates the same row', async () => {
  const { state, request } = fakeSheets();
  const sheet = createSheetSync({ sheetId: 'sheet1', tab: 'Leads', request });
  const store = new Store(path.join(tmp, 's1'));
  const a = conv(store, '919876543210', 'Rahul');
  const b = conv(store, '919811111111', 'Priya');

  await sheet.upsert(a);
  await sheet.upsert(b);
  assert.deepEqual(state.rows[0], HEADERS);
  assert.equal(state.rows.length, 3);
  assert.equal(state.calls.filter((c) => c.startsWith('POST :batchUpdate')).length, 1, 'tab created once');

  // Someone deletes a row above; matching by Lead ID still finds Priya.
  state.rows.splice(1, 1);
  b.lead.goal = 'Muscle gain';
  await sheet.upsert(b);
  assert.equal(state.rows.length, 2);
  assert.equal(state.rows[1][0], b.leadId);
  assert.equal(state.rows[1][HEADERS.indexOf('Goal')], 'Muscle gain');
});

test('CRM webhook: created then updated, retried after a failure', async () => {
  const got = [];
  let failNext = true;
  const srv = http.createServer((req, res) => {
    let body = '';
    req.on('data', (d) => { body += d; });
    req.on('end', () => {
      if (failNext) { failNext = false; res.statusCode = 500; return res.end(); }
      got.push({ secret: req.headers['x-webhook-secret'], body: JSON.parse(body) });
      res.end('{}');
    });
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const store = new Store(path.join(tmp, 's2'));
  const config = { leads: { excel: false, crmWebhookUrl: `http://127.0.0.1:${srv.address().port}/hook`, crmWebhookSecret: 'abc' } };
  const leads = createLeadSync({ store, config });
  try {
    const c = conv(store, '919822222222', 'Amit');
    leads.changed(c);
    await leads.flushAll(); // first POST fails (500), stays queued
    assert.equal(got.length, 0);
    await leads.flushAll(); // retry succeeds
    assert.equal(got[0].body.event, 'lead.created');
    assert.equal(got[0].body.lead.phone, '+919822222222');
    assert.equal(got[0].secret, 'abc');
    c.lead.stage = 'trial_booked';
    leads.changed(c);
    await leads.flushAll();
    assert.equal(got[1].body.event, 'lead.updated');
    assert.equal(got[1].body.lead.status, 'Trial / visit booked');
  } finally {
    leads.stop();
    srv.close();
  }
});
