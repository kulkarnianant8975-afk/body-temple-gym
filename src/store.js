import fs from 'node:fs';
import path from 'node:path';

const MAX_MESSAGES = 300;
const MAX_PROCESSED_IDS = 5000;

/**
 * Every lead's chat and details, kept in one JSON file (data/conversations.json).
 * Plenty for a single gym; written atomically so a crash can't corrupt it.
 */
export class Store {
  constructor(dataDir) {
    this.file = path.join(dataDir, 'conversations.json');
    fs.mkdirSync(dataDir, { recursive: true });
    const saved = fs.existsSync(this.file) ? JSON.parse(fs.readFileSync(this.file, 'utf8')) : {};
    this.conversations = saved.conversations ?? {};
    this.nextLeadNo = saved.nextLeadNo ?? Object.keys(this.conversations).length + 1;
    this.processed = new Set(saved.processed ?? []);
    this.saveTimer = null;
    this.version = 0; // bumps on every change; the admin page polls it
  }

  get(phone) { return this.conversations[phone]; }
  all() { return Object.values(this.conversations).sort((a, b) => a.createdAt.localeCompare(b.createdAt)); }

  create(phone, { profileName = '' } = {}) {
    const now = new Date().toISOString();
    const conv = {
      leadId: `BT-${String(this.nextLeadNo++).padStart(4, '0')}`,
      phone,
      profileName,
      createdAt: now,
      updatedAt: now,
      lastUserAt: now,
      source: 'WhatsApp',
      adHeadline: '',
      adSourceUrl: '',
      lead: {
        name: '', goal: '', preferredTime: '', planInterest: '', visitDateTime: '', language: '',
        stage: 'new', summary: '', needsFollowup: false,
      },
      messages: [],
      brochureSentAt: null,
      paused: false,
      pausedAt: null,
      pauseReason: '',
      optedOut: false,
      rate: { hour: 0, count: 0 },
    };
    this.conversations[phone] = conv;
    return conv;
  }

  addMessage(conv, role, text, extra = {}) {
    const m = { role, text, at: new Date().toISOString(), ...extra };
    conv.messages.push(m);
    if (conv.messages.length > MAX_MESSAGES) conv.messages.splice(0, conv.messages.length - MAX_MESSAGES);
    conv.updatedAt = m.at;
    return m;
  }

  /** Meta re-sends a webhook if we're slow; each message id is handled once. */
  seen(messageId) {
    if (this.processed.has(messageId)) return true;
    this.processed.add(messageId);
    if (this.processed.size > MAX_PROCESSED_IDS) this.processed.delete(this.processed.values().next().value);
    return false;
  }

  save() {
    this.version++;
    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => this.saveNow(), 200);
  }

  saveNow() {
    clearTimeout(this.saveTimer);
    const tmp = `${this.file}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify({
      nextLeadNo: this.nextLeadNo,
      conversations: this.conversations,
      processed: [...this.processed],
    }));
    fs.renameSync(tmp, this.file);
  }
}
