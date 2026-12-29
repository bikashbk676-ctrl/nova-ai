import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';
import { aiStatus } from './ai.js';
import { account } from './routes/account.js';
import { chat } from './routes/chat.js';
import { planner } from './routes/planner.js';
import { study } from './routes/study.js';
import { growth } from './routes/growth.js';
import { devices } from './routes/devices.js';
import { life } from './routes/life.js';

export const app = express();
app.disable('x-powered-by');
if (config.trustProxy) app.set('trust proxy', 1);

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Content-Security-Policy', "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'");
  next();
});
app.use('/api', express.json({ limit: '600kb' }), (req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  // CSRF defence in depth (with SameSite=Strict): writes must be JSON.
  if (!['GET', 'HEAD', 'DELETE'].includes(req.method) && !req.is('application/json')) return res.status(415).json({ error: 'JSON required.' });
  req.body ||= {};
  next();
});

app.get('/api/status', async (req, res) => res.json({ server: 'online', ai: await aiStatus(), provider: config.ai.provider, model: config.ai.model || null }));
for (const router of [account, devices, chat, planner, study, growth, life]) app.use('/api', router);
app.use('/api', (req, res) => res.status(404).json({ error: 'Not found.' }));

if (fs.existsSync(config.webDist)) {
  app.use(express.static(config.webDist));
  app.use((req, res, next) => (req.method === 'GET' ? res.sendFile(path.join(config.webDist, 'index.html')) : next()));
}

app.use((err, req, res, next) => {
  const status = err.status || 500;
  if (status === 500) console.error(err);
  res.status(status).json({ error: status === 500 ? 'Something went wrong on the server.' : err.message });
});
