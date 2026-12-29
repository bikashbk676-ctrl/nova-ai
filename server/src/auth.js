import crypto from 'node:crypto';
import { promisify } from 'node:util';
import { db } from './db.js';
import { fail, sha, randomToken } from './util.js';

const scrypt = promisify(crypto.scrypt);
const DAYS = 30;

export async function hashPassword(password) {
  if (typeof password !== 'string' || password.length < 8 || password.length > 200) fail(400, 'Password must be 8 to 200 characters.');
  const salt = crypto.randomBytes(16);
  return `${salt.toString('hex')}:${(await scrypt(password, salt, 64)).toString('hex')}`;
}
export async function verifyPassword(password, stored) {
  const [salt, hash] = stored.split(':');
  const test = await scrypt(String(password || ''), Buffer.from(salt, 'hex'), 64);
  return crypto.timingSafeEqual(test, Buffer.from(hash, 'hex'));
}

const readCookie = (req) => /(?:^|;\s*)nova=([^;]+)/.exec(req.headers.cookie || '')?.[1];
const cookie = (req, value, maxAge) =>
  `nova=${value}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAge}${req.secure ? '; Secure' : ''}`;

export function startSession(req, res, userId) {
  const token = randomToken();
  db.prepare('DELETE FROM sessions WHERE expires < ?').run(Date.now());
  db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(sha(token), userId, Date.now() + DAYS * 86400000);
  res.setHeader('Set-Cookie', cookie(req, token, DAYS * 86400));
}
export function endSession(req, res) {
  const token = readCookie(req);
  if (token) db.prepare('DELETE FROM sessions WHERE token=?').run(sha(token));
  res.setHeader('Set-Cookie', cookie(req, '', 0));
}
export function requireUser(req, res, next) {
  const token = readCookie(req);
  const user = token && db.prepare('SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token=? AND s.expires>?').get(sha(token), Date.now());
  if (!user) return res.status(401).json({ error: 'Please sign in.' });
  req.user = { ...user, settings: withDefaults(JSON.parse(user.settings)) };
  next();
}

export const DEFAULT_SETTINGS = {
  uiLang: 'en', replyLang: 'auto', voiceLang: 'en-US', voiceName: '', rate: 1, pitch: 1, autoSpeak: false,
  theme: 'midnight', reducedMotion: false, memory: true, saveHistory: true, simple: true, replyLength: 'medium',
};
export const withDefaults = (s) => ({ ...DEFAULT_SETTINGS, ...s });
