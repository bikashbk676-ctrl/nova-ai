import crypto from 'node:crypto';

export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
export const fail = (status, message) => { throw new HttpError(status, message); };
export const sha = (value) => crypto.createHash('sha256').update(value).digest('hex');
export const randomToken = () => crypto.randomBytes(32).toString('base64url');

export function text(value, name, max = 200, required = true) {
  const s = typeof value === 'string' ? value.trim() : '';
  if (!s && required) fail(400, `${name} is required.`);
  if (s.length > max) fail(400, `${name} is too long (max ${max} characters).`);
  return s;
}
export const isDate = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
export const dateOr = (s) => (isDate(s) ? s : new Date().toISOString().slice(0, 10));
export const addDays = (date, n) => new Date(Date.parse(date + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);

/** Small in-memory rate limiter (per server process). */
export function rateLimit(max, windowMs, keyOf = (req) => req.ip) {
  const hits = new Map();
  return (req, res, next) => {
    const now = Date.now();
    const key = keyOf(req);
    const list = (hits.get(key) || []).filter((t) => now - t < windowMs);
    if (list.length >= max) return res.status(429).json({ error: 'Too many requests. Please wait a moment and try again.' });
    list.push(now);
    hits.set(key, list);
    if (hits.size > 5000) hits.clear();
    next();
  };
}
