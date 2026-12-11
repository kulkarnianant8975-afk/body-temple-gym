// What is still missing before the bot can answer real leads. Shown on the
// admin Setup page and in the sidebar; nothing here stops the server running.
import { config } from './config.js';
import { gymGaps } from './gym.js';
import { brochureInfo } from './brochure.js';
import { loadSettings } from './settings.js';

export function setupChecks(gym) {
  const s = loadSettings();
  const w = config.whatsapp;
  const lastConnect = s.lastConnect;
  const haveKeys = Boolean(w.token && w.phoneNumberId && w.appSecret);
  const gaps = gymGaps(gym);
  const brochure = brochureInfo();
  const ownerSet = config.owner.numbers.length > 0;

  const checks = [
    {
      key: 'whatsapp', label: 'Connect WhatsApp', required: true,
      ok: w.dryRun || (haveKeys && (lastConnect ? lastConnect.ok : true)),
      detail: w.dryRun ? 'Test mode: messages are not really sent'
        : !haveKeys ? 'Paste the access token, phone number ID, App ID and App secret'
          : lastConnect && !lastConnect.ok ? 'Connected with problems – see the steps below'
            : lastConnect?.info?.displayPhone ? `Connected: ${lastConnect.info.displayPhone}` : 'Keys saved',
    },
    {
      key: 'gemini', label: 'Gemini AI key', required: true,
      ok: config.gemini.fake || Boolean(config.gemini.apiKey),
      detail: config.gemini.fake ? 'Test AI (no key needed)' : config.gemini.apiKey ? `Using ${config.gemini.model}` : 'Paste the Gemini API key',
    },
    {
      key: 'gym', label: 'Gym details', required: true, ok: gaps.length === 0,
      detail: gaps.length ? `Missing: ${gaps.join(', ')}` : 'Prices, timings and address are filled in',
    },
    {
      key: 'brochure', label: 'Brochure PDF', required: false, ok: brochure.ready,
      detail: brochure.ready ? `${brochure.source === 'uploaded' ? 'Uploaded' : 'Built-in'}: ${brochure.name}` : `${brochure.reason}. The bot works without it but can't send a PDF.`,
    },
    {
      key: 'owner', label: 'Owner alerts', required: false, ok: ownerSet,
      detail: ownerSet ? `Alerts go to ${config.owner.numbers.length} number${config.owner.numbers.length === 1 ? '' : 's'}` : 'Add the owner\'s WhatsApp number to get new-lead alerts',
    },
  ];
  const left = checks.filter((c) => c.required && !c.ok).length;
  const live = left === 0 && !w.dryRun && !config.gemini.fake;
  return { checks, left, live, lastConnect };
}
