/**
 * Web Push reminders, so Android / desktop browsers get notifications while NOVA is closed.
 * These are notifications, not alarms: delivery timing is up to the OS and needs internet.
 */
import webpush from 'web-push';
import { db, items } from './db.js';
import { tasksBetween } from './routes/planner.js';
import { toMin } from './schedule.js';

function keys() {
  const row = db.prepare("SELECT value FROM server_keys WHERE name='vapid'").get();
  if (row) return JSON.parse(row.value);
  const made = webpush.generateVAPIDKeys();
  db.prepare("INSERT INTO server_keys VALUES('vapid',?)").run(JSON.stringify(made));
  return made;
}
export const publicKey = () => keys().publicKey;

export function localNow(tz, at = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(at).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, minutes: Number(p.hour) * 60 + Number(p.minute) };
}

/** Reminders that became due in the last five minutes. */
export function dueReminders(uid, now) {
  const nepali = items.list(uid, 'lifeprofile')[0]?.announce === 'ne';
  return tasksBetween(uid, now.date, 1).filter((t) => {
    if (t.status !== 'pending' || !t.time || t.remind < 0) return false;
    const late = now.minutes - (toMin(t.time) - t.remind);
    return late >= 0 && late < 5;
  }).map((t) => ({ key: `${uid}:${t.id}:${now.date}:${t.time}`, title: nepali ? 'NOVA सम्झना' : 'NOVA reminder', body: `${(nepali && t.titleNe) || t.title} · ${t.time}` }));
}

export async function sendDue(send = (sub, payload) => webpush.sendNotification(sub, payload, { TTL: 600 })) {
  for (const row of db.prepare('SELECT * FROM push_subs').all()) {
    for (const r of dueReminders(row.user_id, localNow(row.tz))) {
      const key = `${r.key}:${row.endpoint}`;
      if (db.prepare('SELECT 1 FROM push_sent WHERE key=?').get(key)) continue;
      db.prepare('INSERT INTO push_sent VALUES(?,?)').run(key, Date.now());
      try { await send(JSON.parse(row.data), JSON.stringify({ title: r.title, body: r.body, tag: r.key })); }
      catch (e) {
        if (e.statusCode === 404 || e.statusCode === 410) db.prepare('DELETE FROM push_subs WHERE endpoint=?').run(row.endpoint);
        else console.error('Push failed:', e.statusCode || e.message);
      }
    }
  }
  db.prepare('DELETE FROM push_sent WHERE at<?').run(Date.now() - 3 * 86400000);
}

export function startPush() {
  const { publicKey: pub, privateKey } = keys();
  webpush.setVapidDetails(process.env.PUSH_CONTACT || 'mailto:admin@example.com', pub, privateKey);
  setInterval(() => sendDue().catch((e) => console.error('Push check failed:', e.message)), 30000).unref();
}
