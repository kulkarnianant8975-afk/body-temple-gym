import express from 'express';
import { config } from './config.js';
import { log } from './log.js';
import { safeEqual } from './admin/auth.js';
import { createAdminRouter } from './admin/router.js';

export function createApp({ bot, store, wa, gym, fetchImpl }) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 'loopback, uniquelocal');

  app.get('/healthz', (_req, res) => res.json({ ok: true, leads: store.all().length }));
  app.get('/', (_req, res) => res.redirect('/admin'));

  // Meta checks the webhook URL once with this GET when you save it.
  app.get('/webhook', (req, res) => {
    const ok = req.query['hub.mode'] === 'subscribe' && config.whatsapp.verifyToken
      && safeEqual(req.query['hub.verify_token'] ?? '', config.whatsapp.verifyToken);
    if (ok) return res.type('text').send(String(req.query['hub.challenge'] ?? ''));
    res.sendStatus(403);
  });

  app.post('/webhook', express.json({ limit: '1mb', verify: (req, _res, buf) => { req.rawBody = buf; } }), (req, res) => {
    if (!wa.verifySignature(req.rawBody, req.get('x-hub-signature-256'))) {
      log.warn('Rejected webhook with a bad or missing signature');
      return res.sendStatus(401);
    }
    res.sendStatus(200); // answer Meta at once; the reply is sent in the background
    bot.onWebhook(req.body).catch((err) => log.error(`Webhook handling failed: ${err.stack ?? err.message}`));
  });

  app.use('/admin', createAdminRouter({ bot, store, gym, fetchImpl }));
  return app;
}
