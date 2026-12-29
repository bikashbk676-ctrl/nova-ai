/**
 * Device companion hub.
 * Rules: a device advertises its own allowlist; the server only accepts actions inside it;
 * sensitive actions wait for the user's confirmation; the device checks the allowlist again.
 * There is deliberately no "run a command" action.
 */
import { Router } from 'express';
import crypto from 'node:crypto';
import { db, items } from '../db.js';
import { tasksBetween } from './planner.js';
import { dateOr } from '../util.js';
import { requireUser } from '../auth.js';
import { fail, text, sha, randomToken, rateLimit } from '../util.js';

export const devices = Router();

export const ACTIONS = {
  open_app: { label: 'Open app', confirm: true },
  open_url: { label: 'Open link', confirm: true },
  list_files: { label: 'List files', confirm: false },
  open_file: { label: 'Open file', confirm: true },
  trash_file: { label: 'Move file to NOVA trash', confirm: true },
  notify: { label: 'Show a message', confirm: false },
  set_alarm: { label: 'Set alarm on this computer', confirm: true },
  remove_alarm: { label: 'Remove alarm from this computer', confirm: true },
};
const ONLINE_MS = 20000;
const json = (s) => JSON.parse(s);
const view = (d) => ({ id: d.id, name: d.name, platform: d.platform, info: json(d.info), capabilities: json(d.capabilities), disabled: json(d.disabled), shareSchedule: Boolean(d.share), online: Date.now() - d.last_seen < ONLINE_MS, lastSeen: d.last_seen });
const commandView = (c) => ({ id: c.id, deviceId: c.device_id, action: c.action, label: ACTIONS[c.action]?.label, args: json(c.args), status: c.status, result: c.result && json(c.result), created: c.created });
const ownDevice = (uid, id) => db.prepare('SELECT * FROM devices WHERE id=? AND user_id=?').get(Number(id), uid) || fail(404, 'Device not found.');

function createCommand(uid, device, action, rawArgs = {}) {
  const spec = Object.hasOwn(ACTIONS, action) ? ACTIONS[action] : fail(400, 'That action is not supported.');
  const caps = json(device.capabilities);
  if (!caps.actions?.includes(action)) fail(403, 'This device does not allow that action.');
  if (json(device.disabled).includes(action)) fail(403, 'You turned this action off for this device.');
  const args = {};
  if (action === 'open_app') args.app = caps.apps?.find((a) => a.id === rawArgs.app)?.id || fail(403, 'That app is not on the device allowlist.');
  if (action === 'open_url') {
    args.url = text(rawArgs.url, 'Link', 500);
    if (!/^https?:\/\//i.test(args.url) || !URL.canParse(args.url)) fail(400, 'Only http and https links are allowed.');
  }
  if (action.endsWith('_file') || action === 'list_files') {
    args.folder = caps.folders?.find((f) => f === rawArgs.folder) || fail(403, 'That folder is not shared by the device.');
    if (action !== 'list_files') {
      args.name = text(rawArgs.name, 'File name', 255);
      if (/[\\/]|^\.\.?$/.test(args.name)) fail(400, 'Invalid file name.');
    }
  }
  if (action === 'notify') args.message = text(rawArgs.message, 'Message', 200);
  if (action === 'set_alarm' || action === 'remove_alarm') {
    // The alarm comes from the database, never from the request body.
    const alarm = items.get(uid, 'alarm', rawArgs.alarmId);
    args.alarmId = Number(rawArgs.alarmId) || fail(400, 'Alarm is required.');
    if (action === 'set_alarm') {
      if (!alarm) fail(404, 'Alarm not found.');
      Object.assign(args, { time: alarm.time, days: alarm.days, label: alarm.label, sound: alarm.sound });
    }
    args.name = alarm ? `${alarm.label} ${alarm.time}` : `alarm ${args.alarmId}`;
  }
  const status = spec.confirm ? 'awaiting_confirmation' : 'queued';
  const r = db.prepare('INSERT INTO commands(user_id,device_id,action,args,status,created) VALUES(?,?,?,?,?,?)').run(uid, device.id, action, JSON.stringify(args), status, Date.now());
  return commandView(db.prepare('SELECT * FROM commands WHERE id=?').get(r.lastInsertRowid));
}

/** "open notepad", "open youtube.com", "क्याल्कुलेटर खोल" -> a command that still needs confirmation. */
export function matchVoiceCommand(uid, message) {
  const m = /^(?:please |nova[, ]+)?(?:open|launch|start) (?:the |my )?(.{1,60}?)(?: on my (?:laptop|computer|pc|phone))?[.!]?$/i.exec(message)
    || /^(.{1,60}?)\s*(?:खोल(?:नुहोस्|नुस्|िदेऊ|िदिनुस्|)|kholnus|kholnuhos|khola)[।.!]?$/i.exec(message);
  if (!m) return null;
  const wanted = m[1].trim().toLowerCase();
  const list = db.prepare('SELECT * FROM devices WHERE user_id=?').all(uid);
  for (const d of list.filter((x) => Date.now() - x.last_seen < ONLINE_MS)) {
    const app = json(d.capabilities).apps?.find((a) => [a.id, a.name, ...(a.aliases || [])].some((n) => String(n).toLowerCase() === wanted));
    const isUrl = /^[a-z0-9-]+(\.[a-z0-9-]+)+(\/\S*)?$/i.test(wanted);
    if (!app && !isUrl) continue;
    try {
      const pending = createCommand(uid, d, app ? 'open_app' : 'open_url', app ? { app: app.id } : { url: `https://${wanted}` });
      return { reply: `Ready to open ${app ? app.name : wanted} on ${d.name}. Please confirm.`, pending };
    } catch (e) { return { reply: e.message }; }
  }
  // Not a known app: let the AI answer (e.g. "start a story").
  return null;
}

/** Only the fields a device needs to show reminders, and only when the user allowed it. */
const scheduleFor = (uid, date) => tasksBetween(uid, dateOr(date), 1).map(({ id, title, titleNe, time, duration, status, remind, occursOn }) => ({ id, title, titleNe, time, duration, status, remind, date: occursOn }));

// ---- Pairing and device-side API (Bearer device token) ----
devices.post('/agent/pair', rateLimit(10, 10 * 60000), (req, res) => {
  const code = text(req.body.code, 'Pairing code', 20).toUpperCase();
  const pairing = db.prepare('SELECT * FROM pairings WHERE code=? AND expires>?').get(sha(code), Date.now()) || fail(403, 'Invalid or expired pairing code.');
  db.prepare('DELETE FROM pairings WHERE code=?').run(sha(code));
  const token = randomToken();
  db.prepare('INSERT INTO devices(user_id,name,platform,token,last_seen) VALUES(?,?,?,?,?)').run(pairing.user_id, text(req.body.name, 'Device name', 60), text(req.body.platform, 'Platform', 30), sha(token), Date.now());
  res.status(201).json({ token });
});

function requireDevice(req, res, next) {
  const token = /^Bearer (.+)$/.exec(req.headers.authorization || '')?.[1];
  req.device = token && db.prepare('SELECT * FROM devices WHERE token=?').get(sha(token));
  if (!req.device) return res.status(401).json({ error: 'This device is not paired.' });
  next();
}

devices.post('/agent/poll', requireDevice, (req, res) => {
  const info = JSON.stringify(req.body.info || {}).slice(0, 4000);
  const caps = JSON.stringify(req.body.capabilities || {});
  if (caps.length > 20000) fail(400, 'Capability list is too large.');
  db.prepare('UPDATE devices SET info=?, capabilities=?, last_seen=? WHERE id=?').run(info.length < 4000 ? info : '{}', caps, Date.now(), req.device.id);
  // Commands not collected within 2 minutes expire so they never run unexpectedly later.
  db.prepare("UPDATE commands SET status='expired' WHERE device_id=? AND status IN ('queued','awaiting_confirmation') AND created<?").run(req.device.id, Date.now() - 120000);
  const disabled = json(req.device.disabled);
  const queued = db.prepare("SELECT * FROM commands WHERE device_id=? AND status='queued' ORDER BY id").all(req.device.id).filter((c) => !disabled.includes(c.action));
  for (const c of queued) db.prepare("UPDATE commands SET status='sent' WHERE id=?").run(c.id);
  res.json({ commands: queued.map(commandView), schedule: req.device.share ? scheduleFor(req.device.user_id, req.body.date) : null });
});
devices.post('/agent/result', requireDevice, (req, res) => {
  const result = JSON.stringify({ ok: Boolean(req.body.ok), message: String(req.body.message || '').slice(0, 300), files: Array.isArray(req.body.files) ? req.body.files.slice(0, 200).map(String) : undefined });
  db.prepare("UPDATE commands SET status=?, result=? WHERE id=? AND device_id=? AND status='sent'").run(req.body.ok ? 'done' : 'failed', result, Number(req.body.id), req.device.id);
  res.json({ ok: true });
});
devices.post('/agent/unpair', requireDevice, (req, res) => { db.prepare('DELETE FROM devices WHERE id=?').run(req.device.id); res.json({ ok: true }); });

// ---- User-side API ----
devices.use(['/devices', '/commands'], requireUser);
devices.post('/devices/pairing-code', (req, res) => {
  const code = crypto.randomBytes(5).toString('hex').toUpperCase();
  db.prepare('DELETE FROM pairings WHERE user_id=? OR expires<?').run(req.user.id, Date.now());
  db.prepare('INSERT INTO pairings VALUES(?,?,?)').run(sha(code), req.user.id, Date.now() + 5 * 60000);
  res.json({ code, expiresInSeconds: 300 });
});
devices.get('/devices', (req, res) => res.json(db.prepare('SELECT * FROM devices WHERE user_id=? ORDER BY id').all(req.user.id).map(view)));
devices.patch('/devices/:id', (req, res) => {
  const d = ownDevice(req.user.id, req.params.id);
  const disabled = Array.isArray(req.body.disabled) ? req.body.disabled.filter((a) => Object.hasOwn(ACTIONS, a)) : json(d.disabled);
  const share = typeof req.body.shareSchedule === 'boolean' ? Number(req.body.shareSchedule) : d.share;
  db.prepare('UPDATE devices SET disabled=?, share=? WHERE id=?').run(JSON.stringify(disabled), share, d.id);
  res.json(view({ ...d, share, disabled: JSON.stringify(disabled) }));
});
devices.delete('/devices/:id', (req, res) => { db.prepare('DELETE FROM devices WHERE id=?').run(ownDevice(req.user.id, req.params.id).id); res.json({ ok: true }); });
devices.get('/commands', (req, res) => res.json(db.prepare('SELECT * FROM commands WHERE user_id=? ORDER BY id DESC LIMIT 20').all(req.user.id).map(commandView)));
devices.post('/devices/:id/commands', (req, res) => res.status(201).json(createCommand(req.user.id, ownDevice(req.user.id, req.params.id), req.body.action, req.body.args)));
devices.post('/commands/:id/:decision', (req, res) => {
  const status = { confirm: 'queued', cancel: 'cancelled' }[req.params.decision] || fail(404, 'Unknown decision.');
  const r = db.prepare("UPDATE commands SET status=?, created=? WHERE id=? AND user_id=? AND status='awaiting_confirmation' AND created>?").run(status, Date.now(), Number(req.params.id), req.user.id, Date.now() - 120000);
  if (!r.changes) fail(409, 'This request expired or was already handled.');
  res.json({ status });
});
