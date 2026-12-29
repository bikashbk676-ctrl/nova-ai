/** Timetable, reminders data and calendar (.ics) import/export. */
import { Router } from 'express';
import { items } from '../db.js';
import { requireUser } from '../auth.js';
import { fail, text, isDate, dateOr, addDays } from '../util.js';
import { weekday } from '../schedule.js';

export const planner = Router();
planner.use(['/tasks', '/calendar'], requireUser);

function clean(body, base = {}) {
  const t = { repeat: 'none', duration: 30, remind: 10, category: 'study', time: '', done: [], ...base };
  if (body.title !== undefined || !base.title) t.title = text(body.title, 'Title', 120);
  if (body.date !== undefined || !base.date) t.date = isDate(body.date) ? body.date : fail(400, 'A valid date is required.');
  if (body.time !== undefined) t.time = body.time === '' || /^([01]\d|2[0-3]):[0-5]\d$/.test(body.time) ? body.time : fail(400, 'Invalid time.');
  if (body.repeat !== undefined) t.repeat = ['none', 'daily', 'weekly'].includes(body.repeat) ? body.repeat : 'none';
  if (body.category !== undefined) t.category = text(body.category, 'Category', 30);
  if (body.duration !== undefined) t.duration = Math.min(720, Math.max(5, Number(body.duration) || 30));
  if (body.remind !== undefined) t.remind = Math.min(1440, Math.max(-1, Number(body.remind)));
  if (body.days !== undefined) {
    const days = Array.isArray(body.days) ? [...new Set(body.days.map(Number))].filter((d) => d >= 0 && d <= 6) : [];
    t.days = days.length ? days : null;
  }
  return t;
}

const occursOn = (t, date) => {
  if (date < t.date || (t.until && date > t.until)) return false;
  if (t.days && t.repeat !== 'none' && !t.days.includes(weekday(date))) return false;
  return t.date === date || t.repeat === 'daily' || (t.repeat === 'weekly' && (Date.parse(date) - Date.parse(t.date)) % (7 * 86400000) === 0);
};

export function tasksBetween(uid, from, days) {
  const all = items.list(uid, 'task');
  const out = [];
  for (let i = 0; i < days; i++) {
    const date = addDays(from, i);
    for (const t of all) {
      if (!occursOn(t, date)) continue;
      // A one-day change (moved, shortened or skipped) never alters the rest of the series.
      const o = t.overrides?.[date] || {};
      const completed = t.done.includes(date);
      out.push({ ...t, time: o.time ?? t.time, duration: o.duration ?? t.duration, occursOn: date, completed, status: completed ? 'done' : o.status || 'pending', changedToday: Boolean(o.time) });
    }
  }
  return out.sort((a, b) => (a.occursOn + (a.time || '99')).localeCompare(b.occursOn + (b.time || '99')));
}

planner.get('/tasks', (req, res) => res.json(tasksBetween(req.user.id, dateOr(req.query.from), Math.min(62, Math.max(1, Number(req.query.days) || 1)))));
planner.post('/tasks', (req, res) => res.status(201).json(items.add(req.user.id, 'task', clean(req.body))));
planner.patch('/tasks/:id', (req, res) => {
  const task = items.get(req.user.id, 'task', req.params.id) || fail(404, 'Task not found.');
  const next = clean(req.body, task);
  // Hand-edited routine entries are kept when the daily routine is regenerated.
  if (task.routineKey) next.edited = true;
  // A new series time replaces one-day moves; skipped and postponed history stays.
  if (next.time !== task.time || next.duration !== task.duration) {
    next.overrides = Object.fromEntries(Object.entries(task.overrides || {}).map(([d, o]) => [d, { status: o.status }]));
  }
  res.json(items.update(req.user.id, 'task', task.id, next));
});
planner.post('/tasks/:id/toggle', (req, res) => {
  const task = items.get(req.user.id, 'task', req.params.id) || fail(404, 'Task not found.');
  const date = isDate(req.body.date) ? req.body.date : fail(400, 'Date required.');
  const done = task.done.includes(date) ? task.done.filter((d) => d !== date) : [...task.done, date];
  res.json(items.update(req.user.id, 'task', task.id, { done }));
});
planner.delete('/tasks/:id', (req, res) => {
  const task = items.get(req.user.id, 'task', req.params.id) || fail(404, 'Task not found.');
  // Remember deleted routine entries so regenerating the routine does not bring them back.
  const profile = task.routineKey && items.list(req.user.id, 'lifeprofile')[0];
  if (profile) items.update(req.user.id, 'lifeprofile', profile.id, { removed: [...new Set([...(profile.removed || []), task.routineKey])] });
  items.remove(req.user.id, 'task', task.id);
  res.json({ ok: true });
});

const esc = (s) => s.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1');
planner.get('/calendar/export', (req, res) => {
  const stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  const events = items.list(req.user.id, 'task').filter((t) => !t.until).map((t) => {
    let first = t.date;
    while (t.days && t.repeat !== 'none' && !t.days.includes(weekday(first))) first = addDays(first, 1);
    const d = first.replaceAll('-', '');
    const lines = ['BEGIN:VEVENT', `UID:task-${t.id}@nova-ai`, `DTSTAMP:${stamp}`, `SUMMARY:${esc(t.title)}`];
    // Floating local times: the calendar app shows them in the user's own time zone.
    lines.push(t.time ? `DTSTART:${d}T${t.time.replace(':', '')}00` : `DTSTART;VALUE=DATE:${d}`);
    if (t.time) lines.push(`DURATION:PT${t.duration}M`);
    if (t.repeat !== 'none') lines.push(t.days ? `RRULE:FREQ=WEEKLY;BYDAY=${t.days.map((d) => ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'][d]).join(',')}` : `RRULE:FREQ=${t.repeat.toUpperCase()}`);
    if (t.time && t.remind >= 0) lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(t.title)}`, `TRIGGER:-PT${t.remind}M`, 'END:VALARM');
    lines.push('END:VEVENT');
    return lines.join('\r\n');
  });
  res.type('text/calendar').attachment('nova-timetable.ics').send(['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//NOVA AI//EN', ...events, 'END:VCALENDAR'].join('\r\n'));
});

planner.post('/calendar/import', (req, res) => {
  const source = text(req.body.ics, 'Calendar file', 500000).replace(/\r?\n[ \t]/g, '');
  const offset = Number(req.body.offsetMinutes) || 0; // browser's UTC offset, for times ending in Z
  let count = 0;
  for (const block of source.split('BEGIN:VEVENT').slice(1, 201)) {
    const title = /^SUMMARY[^:]*:(.*)$/m.exec(block)?.[1]?.trim().replace(/\\n/g, ' ').replace(/\\([,;\\])/g, '$1');
    const start = /^DTSTART[^:]*:(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})\d{2}(Z)?)?/m.exec(block);
    if (!title || !start) continue;
    let [, y, m, d, hh, mm, z] = start;
    let date = `${y}-${m}-${d}`, time = hh ? `${hh}:${mm}` : '';
    if (z) {
      const local = new Date(Date.UTC(+y, +m - 1, +d, +hh, +mm) + offset * 60000).toISOString();
      date = local.slice(0, 10); time = local.slice(11, 16);
    }
    if (!isDate(date)) continue;
    const repeat = /^RRULE:.*FREQ=(DAILY|WEEKLY)/m.exec(block)?.[1]?.toLowerCase() || 'none';
    const exists = items.list(req.user.id, 'task').some((t) => t.title === title.slice(0, 120) && t.date === date && t.time === time);
    if (!exists) { items.add(req.user.id, 'task', clean({ title: title.slice(0, 120), date, time, repeat })); count++; }
  }
  res.json({ imported: count });
});
