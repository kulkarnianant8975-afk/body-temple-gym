import { pathToFileURL } from 'node:url';
import { config, fatalProblems } from './config.js';
import { log } from './log.js';
import { loadCurrentGym } from './gym-store.js';
import { applySettings } from './settings.js';
import { setupChecks } from './setup.js';
import { Store } from './store.js';
import { createLeadSync } from './leads/index.js';
import { createGeminiAI, createFakeAI } from './ai.js';
import { createBot } from './bot.js';
import { createApp } from './app.js';
import * as wa from './whatsapp.js';

export function start() {
  applySettings();
  const gym = loadCurrentGym();
  const fatal = fatalProblems();
  if (fatal.length) {
    const msg = `Cannot start:\n  - ${fatal.join('\n  - ')}`;
    if (config.isProduction) {
      log.error(`${msg}\nSee SETUP.md.`);
      process.exit(1);
    }
    log.warn(msg);
  }
  const setup = setupChecks(gym);
  if (setup.left) {
    log.warn(`Setup not finished (${setup.left} step${setup.left === 1 ? '' : 's'} left): ${setup.checks.filter((c) => c.required && !c.ok).map((c) => `${c.label} – ${c.detail}`).join('; ')}. Open /admin/setup.`);
  }

  const store = new Store(config.dataDir);
  const leads = createLeadSync({ store, config });
  const ai = config.gemini.fake ? createFakeAI() : createGeminiAI(gym);
  const bot = createBot({ store, wa, ai, leads, gym });
  const app = createApp({ bot, store, wa, gym });

  const server = app.listen(config.port, config.host, () => {
    log.info(`Body Temple bot listening on http://${config.host}:${config.port}`);
    log.info(`AI: ${config.gemini.fake ? 'FAKE (test mode)' : `Gemini ${config.gemini.model}`} · WhatsApp: ${config.whatsapp.dryRun ? 'DRY RUN (nothing is sent)' : 'live'} · Leads → ${leads.destinations.join(', ') || 'nowhere!'}`);
  });

  let stopping = false;
  const stop = async (signal) => {
    if (stopping) return;
    stopping = true;
    log.info(`${signal}: finishing queued messages and saving…`);
    server.close();
    await Promise.race([bot.idle(), new Promise((r) => setTimeout(r, 15_000))]);
    await leads.flushAll().catch(() => {});
    store.saveNow();
    leads.stop();
    process.exit(0);
  };
  process.on('SIGTERM', () => stop('SIGTERM'));
  process.on('SIGINT', () => stop('SIGINT'));
  return { app, server, store, bot, leads };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) start();
