import { Router } from 'express';
import { db } from '../db.js';
import { hashPassword, verifyPassword, startSession, endSession, requireUser, withDefaults, DEFAULT_SETTINGS } from '../auth.js';
import { fail, text, rateLimit } from '../util.js';

export const account = Router();
const limit = rateLimit(20, 10 * 60000);
const publicUser = (u) => ({ id: u.id, email: u.email, name: u.name, settings: withDefaults(typeof u.settings === 'string' ? JSON.parse(u.settings) : u.settings) });

account.post('/auth/register', limit, async (req, res) => {
  const email = text(req.body.email, 'Email', 200).toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) fail(400, 'Enter a valid email address.');
  const name = text(req.body.name, 'Name', 60);
  const pass = await hashPassword(req.body.password);
  if (db.prepare('SELECT 1 FROM users WHERE email=?').get(email)) fail(409, 'An account with this email already exists.');
  const { lastInsertRowid } = db.prepare('INSERT INTO users(email,name,pass,created) VALUES(?,?,?,?)').run(email, name, pass, Date.now());
  startSession(req, res, Number(lastInsertRowid));
  res.status(201).json(publicUser({ id: Number(lastInsertRowid), email, name, settings: '{}' }));
});

account.post('/auth/login', limit, async (req, res) => {
  const user = db.prepare('SELECT * FROM users WHERE email=?').get(String(req.body.email || '').trim().toLowerCase());
  if (!user || !(await verifyPassword(req.body.password, user.pass))) fail(401, 'Wrong email or password.');
  startSession(req, res, user.id);
  res.json(publicUser(user));
});

account.post('/auth/logout', (req, res) => { endSession(req, res); res.json({ ok: true }); });
account.get('/me', requireUser, (req, res) => res.json(publicUser(req.user)));

account.patch('/me', requireUser, (req, res) => {
  const name = req.body.name === undefined ? req.user.name : text(req.body.name, 'Name', 60);
  const settings = { ...req.user.settings };
  for (const [k, v] of Object.entries(req.body.settings || {})) {
    if (Object.hasOwn(DEFAULT_SETTINGS, k) && typeof v === typeof DEFAULT_SETTINGS[k]) settings[k] = v;
  }
  db.prepare('UPDATE users SET name=?, settings=? WHERE id=?').run(name, JSON.stringify(settings), req.user.id);
  res.json(publicUser({ ...req.user, name, settings }));
});

account.post('/me/password', requireUser, limit, async (req, res) => {
  if (!(await verifyPassword(req.body.current, req.user.pass))) fail(400, 'Current password is wrong.');
  db.prepare('UPDATE users SET pass=? WHERE id=?').run(await hashPassword(req.body.next), req.user.id);
  db.prepare('DELETE FROM sessions WHERE user_id=?').run(req.user.id);
  startSession(req, res, req.user.id);
  res.json({ ok: true });
});

account.get('/me/export', requireUser, (req, res) => {
  const uid = req.user.id;
  res.attachment('nova-ai-data.json').json({
    profile: publicUser(req.user),
    records: db.prepare('SELECT type,data,created FROM items WHERE user_id=?').all(uid).map((r) => ({ type: r.type, created: r.created, ...JSON.parse(r.data) })),
    conversations: db.prepare('SELECT * FROM conversations WHERE user_id=?').all(uid).map((c) => ({ title: c.title, messages: db.prepare('SELECT role,content,created FROM messages WHERE conversation_id=? ORDER BY id').all(c.id) })),
  });
});

account.delete('/me', requireUser, limit, async (req, res) => {
  if (!(await verifyPassword(req.body.password, req.user.pass))) fail(400, 'Password is wrong.');
  db.prepare('DELETE FROM users WHERE id=?').run(req.user.id);
  endSession(req, res);
  res.json({ ok: true });
});
