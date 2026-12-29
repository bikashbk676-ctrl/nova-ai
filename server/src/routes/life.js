/** Lifestyle system: routine, English practice, movement, entertainment, sleep, meals, alarms, reports. */
import { Router } from 'express';
import { db, items } from '../db.js';
import { requireUser } from '../auth.js';
import { aiConfigured, complete, completeJson } from '../ai.js';
import { tasksBetween } from './planner.js';
import { publicKey } from '../push.js';
import { DEFAULT_PROFILE, generateRoutine, reorganize, sleepInfo, toMin, weekday } from '../schedule.js';
import { WORDS, CHALLENGES, FACTS, SCENARIOS, ROUTINES } from '../lifecontent.js';
import { fail, text, isDate, dateOr, addDays, rateLimit } from '../util.js';

export const life = Router();
life.use('/life', requireUser);
const aiLimit = rateLimit(20, 60000, (r) => r.user.id);

const isTime = (s) => typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
const needDate = (s) => (isDate(s) ? s : fail(400, 'A valid date is required.'));
const clamp = (v, lo, hi, d) => (Number.isFinite(Number(v)) ? Math.min(hi, Math.max(lo, Math.round(Number(v)))) : d);
const dayList = (v, d) => (Array.isArray(v) ? [...new Set(v.map(Number))].filter((x) => x >= 0 && x <= 6).sort() : d);
const dayNumber = (date) => Math.floor(Date.parse(date) / 86400000);
const pick = (list, date) => list[dayNumber(date) % list.length];
/** One record per user per date (or a single record when date is null). */
const one = (uid, type, date) => items.list(uid, type).find((x) => date === null || x.date === date);
function upsert(uid, type, date, patch) {
  const found = one(uid, type, date);
  return found ? items.update(uid, type, found.id, patch) : items.add(uid, type, { ...(date !== null && { date }), ...patch });
}
export const profileOf = (uid) => {
  const { id, created, ...saved } = one(uid, 'lifeprofile', null) || {};
  return { ...DEFAULT_PROFILE, ...saved };
};

// ---- Profile and routine ----
const profileView = (uid) => {
  const p = profileOf(uid);
  return { ...p, sleep: sleepInfo(p.wake, p.bed), hasRoutine: items.list(uid, 'task').some((t) => t.routineKey && !t.until) };
};
life.get('/life/profile', (req, res) => res.json(profileView(req.user.id)));

function cleanProfile(body, base) {
  const p = { ...base };
  for (const k of ['wake', 'bed', 'collegeStart', 'collegeEnd']) if (body[k] !== undefined) p[k] = isTime(body[k]) ? body[k] : fail(400, `Invalid time for ${k}.`);
  if (toMin(p.collegeEnd) <= toMin(p.collegeStart)) fail(400, 'College must end after it starts.');
  if (toMin(p.bed) <= toMin(p.collegeEnd) || toMin(p.bed) <= toMin(p.wake)) fail(400, 'Bedtime must be in the evening, after college (before midnight).');
  p.commute = clamp(body.commute, 0, 180, p.commute);
  p.windDown = clamp(body.windDown, 0, 120, p.windDown);
  p.gameBreakEvery = clamp(body.gameBreakEvery, 10, 120, p.gameBreakEvery);
  p.collegeDays = dayList(body.collegeDays, p.collegeDays);
  p.restDays = dayList(body.restDays, p.restDays);
  if (Array.isArray(body.gaming) && body.gaming.length === 7) p.gaming = body.gaming.map((m) => clamp(m, 0, 240, 60));
  if (['beginner', 'intermediate', 'advanced'].includes(body.level)) p.level = body.level;
  if (['ne', 'en'].includes(body.announce)) p.announce = body.announce;
  if (body.location === null) p.location = null;
  else if (body.location) {
    const lat = Number(body.location.lat), lon = Number(body.location.lon);
    if (!(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) fail(400, 'Invalid location.');
    p.location = { lat: Math.round(lat * 10) / 10, lon: Math.round(lon * 10) / 10 }; // ~10 km is enough for weather
  }
  return p;
}
life.put('/life/profile', (req, res) => {
  const uid = req.user.id;
  upsert(uid, 'lifeprofile', null, cleanProfile(req.body, profileOf(uid)));
  res.json(profileView(uid));
});

/** Creates or refreshes the daily routine. Hand-edited entries and past history are kept. */
life.post('/life/routine', (req, res) => {
  const uid = req.user.id, today = needDate(req.body.date);
  const p = profileOf(uid);
  const generated = generateRoutine(p);
  const { warnings } = generated;
  if (req.body.replaceEdited === true) p.removed = [];
  const blocks = generated.blocks.filter((b) => !p.removed?.includes(b.routineKey));
  const old = items.list(uid, 'task').filter((t) => t.routineKey && !t.until);
  const kept = new Set();
  const replaceEdited = req.body.replaceEdited === true;
  const remindFor = (b) => (b.key === 'sleep' ? p.windDown : ['free', 'college'].includes(b.key) ? -1 : 0);
  db.exec('BEGIN');
  try {
    for (const b of blocks) {
      const match = old.find((t) => !kept.has(t.id) && t.routineKey === b.routineKey && t.days?.some((d) => b.days.includes(d)));
      if (match?.edited && !replaceEdited) { kept.add(match.id); continue; }
      const data = { title: b.title, titleNe: b.titleNe, category: b.category, time: b.time, duration: b.duration, days: b.days, routineKey: b.routineKey, repeat: 'daily', remind: remindFor(b), edited: false };
      if (match && match.time === b.time && match.duration === b.duration && String(match.days) === String(b.days)) { kept.add(match.id); items.update(uid, 'task', match.id, data); continue; }
      // A changed block is a new entry; today's ticks and one-day changes move with it.
      const current = Object.entries(match?.overrides || {}).filter(([d]) => d >= today).map(([d, o]) => [d, { status: o.status }]);
      items.add(uid, 'task', { ...data, date: today, done: (match?.done || []).filter((d) => d >= today), overrides: Object.fromEntries(current) });
    }
    // Replaced entries stop yesterday, so earlier days still show what was planned then.
    const planned = new Set(blocks.map((b) => b.routineKey));
    for (const t of old) {
      if (kept.has(t.id)) continue;
      // Never silently drop something the user wrote, even if the new times leave no room for it.
      if (t.edited && !replaceEdited) {
        if (!planned.has(t.routineKey)) warnings.push(`Your edited entry "${t.title}" was kept at ${t.time}. It may now overlap another activity.`);
        continue;
      }
      if (t.date < today) items.update(uid, 'task', t.id, { until: addDays(today, -1) });
      else items.remove(uid, 'task', t.id);
    }
    upsert(uid, 'lifeprofile', null, p);
    if (!items.list(uid, 'alarm').length) items.add(uid, 'alarm', { label: 'Morning alarm', time: p.wake, days: [0, 1, 2, 3, 4, 5, 6], sound: 'sunrise', enabled: true, kind: 'wake' });
    else for (const a of items.list(uid, 'alarm').filter((x) => x.kind === 'wake' && !x.edited)) items.update(uid, 'alarm', a.id, { time: p.wake });
    db.exec('COMMIT');
  } catch (e) { db.exec('ROLLBACK'); throw e; }
  res.json({ warnings, sleep: sleepInfo(p.wake, p.bed) });
});

const occurrence = (uid, id, date) => tasksBetween(uid, date, 1).find((t) => t.id === Number(id)) || fail(404, 'That activity is not on this day.');
function setOverride(uid, id, date, patch) {
  const task = items.get(uid, 'task', id);
  items.update(uid, 'task', task.id, { overrides: { ...task.overrides, [date]: { ...task.overrides?.[date], ...patch } } });
}
function postpone(uid, occ, date) {
  setOverride(uid, occ.id, date, { status: 'postponed' });
  const next = addDays(date, 1);
  // A repeating entry already appears tomorrow if it is planned for that weekday.
  if (tasksBetween(uid, next, 1).some((t) => t.id === occ.id)) return;
  items.add(uid, 'task', { title: occ.title, titleNe: occ.titleNe, category: occ.category, date: next, time: occ.time, duration: occ.duration, repeat: 'none', remind: occ.remind, done: [] });
}
life.post('/life/activity/:id', (req, res) => {
  const uid = req.user.id, date = needDate(req.body.date);
  const occ = occurrence(uid, req.params.id, date);
  const action = req.body.action;
  if (action === 'skip') setOverride(uid, occ.id, date, { status: 'skipped' });
  else if (action === 'reset') setOverride(uid, occ.id, date, { status: undefined, time: undefined, duration: undefined });
  else if (action === 'postpone') postpone(uid, occ, date);
  else if (action === 'move') setOverride(uid, occ.id, date, { status: undefined, time: isTime(req.body.time) ? req.body.time : fail(400, 'Invalid time.') });
  else fail(400, 'Unknown action.');
  res.json({ ok: true });
});

/** Preview first; nothing changes until the user sends apply: true. */
life.post('/life/reorganize', (req, res) => {
  const uid = req.user.id, date = needDate(req.body.date);
  const now = isTime(req.body.time) ? toMin(req.body.time) : fail(400, 'Time is required.');
  const p = profileOf(uid);
  const list = tasksBetween(uid, date, 1);
  const moves = reorganize(list, now, p.bed, p.windDown);
  if (req.body.apply === true) {
    for (const m of moves) {
      if (m.action === 'move') setOverride(uid, m.id, date, { time: m.time, duration: m.duration });
      else if (m.action === 'skip') setOverride(uid, m.id, date, { status: 'skipped' });
      else postpone(uid, list.find((t) => t.id === m.id), date);
    }
  }
  res.json({ moves, applied: req.body.apply === true });
});

// ---- English teacher ----
async function wordsFor(uid, date) {
  const found = one(uid, 'words', date);
  if (found) return found;
  const start = (dayNumber(date) * 5) % WORDS.length;
  let words = WORDS.slice(start, start + 5), source = 'built-in';
  if (aiConfigured()) {
    try {
      const past = items.list(uid, 'words').slice(-20).flatMap((w) => w.words.map((x) => x.word));
      const out = await completeJson('You teach English to a Nepali college student.', `5 useful everyday words for a ${profileOf(uid).level} learner. Avoid: ${past.join(', ') || 'none'}. JSON: {"words":[{"word":"","meaning":"simple English","nepali":"meaning in Nepali","example":""}]}`);
      const good = (out.words || []).filter((w) => w.word && w.meaning).slice(0, 5).map((w) => ({ word: String(w.word), meaning: String(w.meaning), nepali: String(w.nepali || ''), example: String(w.example || '') }));
      if (good.length === 5) { words = good; source = 'ai'; }
    } catch (e) { console.error('Word generation failed:', e.message); }
  }
  // Another request may have saved today's words while the AI was answering.
  return one(uid, 'words', date) || items.add(uid, 'words', { date, words, source, learned: false });
}

const sessions = (uid) => items.list(uid, 'engsession');
function englishWeek(uid, date) {
  const from = addDays(date, -6);
  const inWeek = (x) => x.date >= from && x.date <= date;
  const s = sessions(uid).filter(inWeek).filter((x) => x.seconds > 0);
  return {
    from, to: date,
    days: Array.from({ length: 7 }, (_, i) => { const d = addDays(from, i); return { date: d, minutes: Math.round(s.filter((x) => x.date === d).reduce((n, x) => n + x.seconds, 0) / 60) }; }),
    sessions: s.length, minutes: Math.round(s.reduce((n, x) => n + x.seconds, 0) / 60),
    words: items.list(uid, 'words').filter(inWeek).filter((w) => w.learned).length * 5,
    challenges: items.list(uid, 'challenge').filter(inWeek).length,
    corrections: sessions(uid).filter(inWeek).flatMap((x) => x.corrections).slice(-10),
  };
}
life.get('/life/english', aiLimit, async (req, res) => {
  const uid = req.user.id, date = dateOr(req.query.date);
  const [en, ne] = pick(CHALLENGES, date);
  res.json({
    level: profileOf(uid).level, aiReady: aiConfigured(),
    words: await wordsFor(uid, date),
    challenge: { en, ne, done: Boolean(one(uid, 'challenge', date)) },
    scenarios: Object.entries(SCENARIOS).map(([key, [label]]) => ({ key, label })),
    week: englishWeek(uid, date),
  });
});
life.post('/life/english/words', (req, res) => {
  const date = needDate(req.body.date);
  one(req.user.id, 'words', date) || fail(404, 'Open today\'s words first.');
  upsert(req.user.id, 'words', date, { learned: true });
  res.json({ ok: true });
});
life.post('/life/english/challenge', (req, res) => { upsert(req.user.id, 'challenge', needDate(req.body.date), {}); res.json({ ok: true }); });

life.post('/life/english/session', (req, res) => {
  const scenario = Object.hasOwn(SCENARIOS, req.body.scenario) ? req.body.scenario : 'free';
  const s = items.add(req.user.id, 'engsession', { date: needDate(req.body.date), scenario, started: Date.now(), seconds: 0, turns: [{ role: 'assistant', content: SCENARIOS[scenario][2] }], corrections: [] });
  res.status(201).json({ id: s.id, opener: SCENARIOS[scenario][2] });
});
const ownSession = (req) => items.get(req.user.id, 'engsession', req.params.id) || fail(404, 'Session not found.');
/** Counts practice time from real activity: gaps between messages, at most 2 minutes each. */
const elapsed = (s) => Math.round(s.seconds + Math.min(120, (Date.now() - (s.lastAt || s.started)) / 1000));

life.post('/life/english/session/:id/turn', aiLimit, async (req, res) => {
  const s = ownSession(req);
  const message = text(req.body.message, 'Message', 1000);
  const p = profileOf(req.user.id);
  const system = [
    `You are NOVA, a warm spoken-English teacher for a Nepali college student. Level: ${p.level}.`,
    `Roleplay: ${SCENARIOS[s.scenario][1]} Stay in the scene and end with one short question so the student keeps talking.`,
    'Keep the spoken reply under 50 words in English, with vocabulary suited to the level. Plain text only.',
    'If the student\'s last message has a grammar or sentence mistake, add after your reply: <fix>what they said | corrected sentence | short reason in simple Nepali</fix>. Add one tag per mistake, at most 2. Ignore capitals and punctuation, because the text comes from speech recognition.',
  ].join('\n');
  const history = s.turns.slice(-12);
  while (history[0]?.role === 'assistant') history.shift();
  const raw = await complete(system, [...history, { role: 'user', content: message }], 500);
  const fixes = [...raw.matchAll(/<fix>([\s\S]*?)<\/fix>/g)].map((m) => m[1].split('|').map((x) => x.trim())).filter((x) => x.length >= 3).map(([said, better, why]) => ({ said, better, why }));
  const reply = raw.replace(/<fix>[\s\S]*?<\/fix>/g, '').trim();
  const now = items.get(req.user.id, 'engsession', s.id);
  const saved = items.update(req.user.id, 'engsession', s.id, {
    turns: [...now.turns, { role: 'user', content: message }, { role: 'assistant', content: reply }].slice(-80),
    corrections: [...now.corrections, ...fixes].slice(-60), seconds: elapsed(now), lastAt: Date.now(),
  });
  res.json({ reply, fixes, seconds: saved.seconds });
});
life.post('/life/english/session/:id/end', (req, res) => {
  const s = ownSession(req);
  // A session with nothing said does not count as practice.
  if (!s.turns.some((t) => t.role === 'user')) { items.remove(req.user.id, 'engsession', s.id); return res.json({ seconds: 0 }); }
  const saved = items.update(req.user.id, 'engsession', s.id, { seconds: s.ended ? s.seconds : elapsed(s), lastAt: Date.now(), ended: true });
  res.json({ seconds: saved.seconds });
});

// ---- Movement ----
life.get('/life/workout', (req, res) => {
  const uid = req.user.id, date = dateOr(req.query.date);
  const log = items.list(uid, 'workout');
  res.json({
    restDay: profileOf(uid).restDays.includes(weekday(date)),
    routine: pick(ROUTINES, date), routines: ROUTINES,
    today: log.find((x) => x.date === date) || null,
    week: Array.from({ length: 7 }, (_, i) => { const d = addDays(date, i - 6); return { date: d, status: log.find((x) => x.date === d)?.status || null }; }),
  });
});
life.post('/life/workout', (req, res) => {
  const date = needDate(req.body.date);
  const status = ['done', 'partly', 'rest', 'skipped'].includes(req.body.status) ? req.body.status : fail(400, 'Unknown status.');
  res.json(upsert(req.user.id, 'workout', date, { status, routine: text(req.body.routine, 'Routine', 60, false) }));
});

// ---- Entertainment ----
function gamingDay(uid, date) {
  const list = items.list(uid, 'gaming').filter((x) => x.date === date);
  const running = items.list(uid, 'gaming').find((x) => !x.ended) || null;
  // A forgotten timer is counted for at most 4 hours.
  const minutes = list.reduce((n, x) => n + Math.min(240, Math.round(((x.ended || Date.now()) - x.started) / 60000)), 0);
  return { minutes, allowance: profileOf(uid).gaming[weekday(date)], running };
}
life.get('/life/gaming', (req, res) => {
  const uid = req.user.id, date = dateOr(req.query.date);
  res.json({ ...gamingDay(uid, date), breakEvery: profileOf(uid).gameBreakEvery, week: Array.from({ length: 7 }, (_, i) => { const d = addDays(date, i - 6); return { date: d, minutes: gamingDay(uid, d).minutes }; }) });
});
life.post('/life/gaming/start', (req, res) => {
  const uid = req.user.id, date = needDate(req.body.date);
  if (!items.list(uid, 'gaming').some((x) => !x.ended)) items.add(uid, 'gaming', { date, started: Date.now(), ended: null });
  res.json(gamingDay(uid, date));
});
life.post('/life/gaming/stop', (req, res) => {
  const uid = req.user.id;
  for (const g of items.list(uid, 'gaming').filter((x) => !x.ended)) items.update(uid, 'gaming', g.id, { ended: Date.now() });
  res.json(gamingDay(uid, needDate(req.body.date)));
});

// ---- Sleep and meals ----
const sleepWeek = (uid, date) => {
  const log = items.list(uid, 'sleep');
  return Array.from({ length: 7 }, (_, i) => {
    const d = addDays(date, i - 6), e = log.find((x) => x.date === d);
    return { date: d, bed: e?.bed || '', wake: e?.wake || '', hours: e?.bed && e?.wake ? sleepInfo(e.wake, e.bed).hours : null };
  });
};
life.get('/life/sleep', (req, res) => {
  const uid = req.user.id, date = dateOr(req.query.date), p = profileOf(uid);
  const week = sleepWeek(uid, date);
  const nights = week.filter((n) => n.hours !== null);
  // Bedtimes after midnight count as later than evening ones.
  const beds = nights.map((n) => toMin(n.bed) + (toMin(n.bed) < 720 ? 1440 : 0));
  res.json({ plan: { wake: p.wake, bed: p.bed, windDown: p.windDown, ...sleepInfo(p.wake, p.bed) }, week, average: nights.length ? Math.round((nights.reduce((n, x) => n + x.hours, 0) / nights.length) * 10) / 10 : null, bedSpread: beds.length > 1 ? Math.max(...beds) - Math.min(...beds) : null });
});
/** A night is stored under the date you wake up. */
life.post('/life/sleep', (req, res) => {
  const date = needDate(req.body.date);
  const patch = {};
  for (const k of ['bed', 'wake']) if (req.body[k]) patch[k] = isTime(req.body[k]) ? req.body[k] : fail(400, 'Invalid time.');
  if (!Object.keys(patch).length) fail(400, 'Enter a bedtime or wake time.');
  res.json(upsert(req.user.id, 'sleep', date, patch));
});

const MEALS = ['breakfast', 'lunch', 'snacks', 'dinner'];
life.get('/life/meals', (req, res) => res.json(one(req.user.id, 'meals', dateOr(req.query.date))?.logged || {}));
life.post('/life/meals', (req, res) => {
  const date = needDate(req.body.date);
  const meal = MEALS.includes(req.body.meal) ? req.body.meal : fail(400, 'Unknown meal.');
  const logged = { ...one(req.user.id, 'meals', date)?.logged };
  if (req.body.eaten === false) delete logged[meal];
  else logged[meal] = text(req.body.note, 'Note', 120, false) || true;
  res.json(upsert(req.user.id, 'meals', date, { logged }).logged);
});

// ---- Alarms ----
function cleanAlarm(body, base) {
  const a = { label: 'Alarm', time: '', days: [0, 1, 2, 3, 4, 5, 6], sound: 'sunrise', enabled: true, kind: 'custom', ...base };
  if (body.label !== undefined) a.label = text(body.label, 'Label', 60);
  if (body.time !== undefined || !a.time) a.time = isTime(body.time) ? body.time : fail(400, 'Alarm time is required.');
  if (body.days !== undefined) a.days = dayList(body.days, []).length ? dayList(body.days, []) : fail(400, 'Choose at least one day.');
  if (body.sound !== undefined) a.sound = ['sunrise', 'bells', 'pulse', 'birds', 'custom'].includes(body.sound) ? body.sound : 'sunrise';
  if (body.enabled !== undefined) a.enabled = Boolean(body.enabled);
  return a;
}
life.get('/life/alarms', (req, res) => res.json(items.list(req.user.id, 'alarm')));
life.post('/life/alarms', (req, res) => {
  if (items.list(req.user.id, 'alarm').length >= 10) fail(400, 'You can keep up to 10 alarms.');
  res.status(201).json(items.add(req.user.id, 'alarm', cleanAlarm(req.body)));
});
life.patch('/life/alarms/:id', (req, res) => {
  const a = items.get(req.user.id, 'alarm', req.params.id) || fail(404, 'Alarm not found.');
  res.json(items.update(req.user.id, 'alarm', a.id, { ...cleanAlarm(req.body, a), edited: a.edited || req.body.time !== undefined }));
});
life.delete('/life/alarms/:id', (req, res) => { items.remove(req.user.id, 'alarm', req.params.id) || fail(404, 'Alarm not found.'); res.json({ ok: true }); });

// ---- Morning briefing ----
const SKY = [[0, 'clear', 'सफा'], [3, 'cloudy', 'बादल लागेको'], [48, 'foggy', 'कुहिरो'], [67, 'rainy', 'पानी पर्ने'], [77, 'snowy', 'हिउँ पर्ने'], [82, 'showery', 'झरी'], [99, 'stormy', 'आँधीबेरी']];
const weatherCache = new Map();
async function weather(location) {
  if (!location) return null;
  const key = `${location.lat},${location.lon}`;
  const hit = weatherCache.get(key);
  if (hit && Date.now() - hit.at < 30 * 60000) return hit.value;
  try {
    const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${location.lat}&longitude=${location.lon}&current=temperature_2m,weather_code&daily=temperature_2m_max,precipitation_probability_max&forecast_days=1&timezone=auto`, { signal: AbortSignal.timeout(5000) });
    if (!r.ok) return null;
    const d = await r.json();
    const sky = SKY.find(([max]) => d.current.weather_code <= max) || SKY[1];
    const value = { now: Math.round(d.current.temperature_2m), high: Math.round(d.daily.temperature_2m_max[0]), rain: d.daily.precipitation_probability_max[0] ?? 0, sky: sky[1], skyNe: sky[2] };
    weatherCache.set(key, { at: Date.now(), value });
    return value;
  } catch { return null; } // Weather is optional: the briefing works without it.
}
life.get('/life/morning', aiLimit, async (req, res) => {
  const uid = req.user.id, date = dateOr(req.query.date), p = profileOf(uid);
  const [fact, factNe] = pick(FACTS, date);
  const [challenge, challengeNe] = pick(CHALLENGES, date);
  res.json({
    name: req.user.name.split(' ')[0], announce: p.announce, weather: await weather(p.location), hasLocation: Boolean(p.location),
    fact: { en: fact, ne: factNe }, challenge: { en: challenge, ne: challengeNe },
    agenda: tasksBetween(uid, date, 1).filter((t) => t.time && !['wake', 'sleep', 'rest'].includes(t.category) && t.status === 'pending').map(({ title, titleNe, time }) => ({ title, titleNe, time })),
  });
});

// ---- Daily report ----
life.get('/life/report', (req, res) => {
  const uid = req.user.id, date = dateOr(req.query.date);
  const tasks = tasksBetween(uid, date, 1).filter((t) => !['sleep', 'wake', 'rest'].includes(t.category));
  const names = (status) => tasks.filter((t) => t.status === status).map((t) => t.title);
  const study = tasks.filter((t) => ['study', 'homework', 'exam'].includes(t.category));
  res.json({
    date,
    study: { done: study.filter((t) => t.status === 'done').length, planned: study.length, lessons: items.list(uid, 'lessondone').filter((x) => x.date === date).length, quizzes: items.list(uid, 'attempt').filter((x) => x.date === date).length },
    english: { minutes: Math.round(sessions(uid).filter((x) => x.date === date).reduce((n, x) => n + x.seconds, 0) / 60), words: one(uid, 'words', date)?.learned ? 5 : 0, challenge: Boolean(one(uid, 'challenge', date)) },
    workout: one(uid, 'workout', date)?.status || null,
    meals: one(uid, 'meals', date)?.logged || {},
    gaming: (({ minutes, allowance }) => ({ minutes, allowance }))(gamingDay(uid, date)),
    tasks: { done: names('done'), postponed: names('postponed'), skipped: names('skipped'), open: names('pending') },
    tomorrow: tasksBetween(uid, addDays(date, 1), 1).filter((t) => t.time).map(({ title, time, category }) => ({ title, time, category })),
  });
});

// ---- Push notification subscription (only after the user allows notifications) ----
life.get('/life/push', (req, res) => res.json({ publicKey: publicKey() }));
life.post('/life/push', (req, res) => {
  const sub = req.body.subscription;
  const endpoint = text(sub?.endpoint, 'Subscription', 1000);
  // Only known browser push services, so the server can never be pointed at another host.
  const host = URL.canParse(endpoint) && new URL(endpoint).protocol === 'https:' ? new URL(endpoint).hostname : '';
  if (!/(^|\.)(googleapis\.com|mozilla\.com|windows\.com|apple\.com)$/.test(host)) fail(400, 'This browser\'s push service is not supported.');
  const tz = text(req.body.tz, 'Time zone', 60);
  try { new Intl.DateTimeFormat('en', { timeZone: tz }); } catch { fail(400, 'Unknown time zone.'); }
  if (!sub.keys?.p256dh || !sub.keys?.auth) fail(400, 'Incomplete subscription.');
  db.prepare('INSERT OR REPLACE INTO push_subs VALUES(?,?,?,?)').run(endpoint, req.user.id, JSON.stringify({ endpoint, keys: { p256dh: String(sub.keys.p256dh), auth: String(sub.keys.auth) } }), tz);
  res.status(201).json({ ok: true });
});
life.delete('/life/push', (req, res) => { db.prepare('DELETE FROM push_subs WHERE user_id=?').run(req.user.id); res.json({ ok: true }); });
