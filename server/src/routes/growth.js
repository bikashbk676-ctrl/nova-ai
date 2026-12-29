/** Goals, habits, development plans and weekly reports. */
import { Router } from 'express';
import { items } from '../db.js';
import { requireUser } from '../auth.js';
import { aiConfigured, completeJson } from '../ai.js';
import { tasksBetween } from './planner.js';
import { progressFor } from './study.js';
import { fail, text, isDate, dateOr, addDays, rateLimit } from '../util.js';

export const growth = Router();
growth.use(['/goals', '/habits', '/plans', '/report'], requireUser);
const need = (req, type) => items.get(req.user.id, type, req.params.id) || fail(404, 'Not found.');
const removeRoute = (path, type) => growth.delete(`${path}/:id`, (req, res) => { need(req, type); items.remove(req.user.id, type, req.params.id); res.json({ ok: true }); });

growth.get('/goals', (req, res) => res.json(items.list(req.user.id, 'goal')));
growth.post('/goals', (req, res) => res.status(201).json(items.add(req.user.id, 'goal', {
  title: text(req.body.title, 'Goal', 120), period: req.body.period === 'daily' ? 'daily' : 'long',
  date: dateOr(req.body.date), progress: 0,
})));
growth.patch('/goals/:id', (req, res) => {
  const goal = need(req, 'goal');
  res.json(items.update(req.user.id, 'goal', goal.id, { progress: Math.min(100, Math.max(0, Math.round(Number(req.body.progress) || 0))) }));
});
removeRoute('/goals', 'goal');

const streakOf = (log, today) => {
  let n = 0;
  for (let d = log.includes(today) ? today : addDays(today, -1); log.includes(d); d = addDays(d, -1)) n++;
  return n;
};
growth.get('/habits', (req, res) => {
  const today = dateOr(req.query.date);
  res.json(items.list(req.user.id, 'habit').map((h) => ({ ...h, streak: streakOf(h.log, today), week: Array.from({ length: 7 }, (_, i) => { const date = addDays(today, i - 6); return { date, done: h.log.includes(date) }; }) })));
});
growth.post('/habits', (req, res) => res.status(201).json(items.add(req.user.id, 'habit', { title: text(req.body.title, 'Habit', 80), log: [] })));
growth.post('/habits/:id/toggle', (req, res) => {
  const h = need(req, 'habit');
  const date = isDate(req.body.date) ? req.body.date : fail(400, 'Date required.');
  res.json(items.update(req.user.id, 'habit', h.id, { log: h.log.includes(date) ? h.log.filter((d) => d !== date) : [...h.log, date] }));
});
removeRoute('/habits', 'habit');

growth.get('/plans', (req, res) => res.json(items.list(req.user.id, 'plan').reverse()));
growth.post('/plans', rateLimit(10, 60000, (r) => r.user.id), async (req, res) => {
  const skill = text(req.body.skill, 'Skill', 80);
  let steps, source = 'template';
  if (aiConfigured()) {
    try {
      const out = await completeJson('You write practical 4-week skill plans.', `Skill: ${skill}. JSON: {"steps":["Week 1: ...","Week 2: ...","Week 3: ...","Week 4: ..."]}`);
      steps = (out.steps || []).map(String).slice(0, 8);
      source = 'ai';
    } catch (e) { console.error('Plan generation failed:', e.message); }
  }
  if (!steps?.length) {
    source = 'template';
    steps = [`Week 1: Learn the basics of ${skill}. Practise 20 minutes a day.`, `Week 2: Copy three small examples of ${skill} and note what is hard.`, `Week 3: Make one small project using ${skill}.`, `Week 4: Show your work to someone, get feedback and improve it.`];
  }
  res.status(201).json(items.add(req.user.id, 'plan', { skill, source, steps: steps.map((s) => ({ text: s, done: false })) }));
});
growth.post('/plans/:id/toggle', (req, res) => {
  const plan = need(req, 'plan');
  const steps = plan.steps.map((s, i) => (i === req.body.index ? { ...s, done: !s.done } : s));
  res.json(items.update(req.user.id, 'plan', plan.id, { steps }));
});
removeRoute('/plans', 'plan');

growth.get('/report', (req, res) => {
  const uid = req.user.id, today = dateOr(req.query.date);
  const tasks = tasksBetween(uid, addDays(today, -6), 7).filter((t) => !['sleep', 'wake', 'rest', 'college'].includes(t.category) && t.status !== 'skipped');
  const habits = items.list(uid, 'habit'), attempts = items.list(uid, 'attempt'), lessons = items.list(uid, 'lessondone');
  const days = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(today, i - 6);
    const t = tasks.filter((x) => x.occursOn === date);
    return { date, tasks: t.length, done: t.filter((x) => x.completed).length, habits: habits.filter((h) => h.log.includes(date)).length, lessons: lessons.filter((l) => l.date === date).length, quizzes: attempts.filter((a) => a.date === date).length };
  });
  const sum = (k) => days.reduce((n, d) => n + d[k], 0);
  const totals = { tasks: sum('tasks'), done: sum('done'), habits: sum('habits'), lessons: sum('lessons'), quizzes: sum('quizzes') };
  const possible = totals.tasks + habits.length * 7;
  const score = possible ? Math.round(((totals.done + totals.habits) / possible) * 100) : null;
  const tips = [];
  if (!totals.tasks) tips.push('Plan at least one task for tomorrow in the Timetable.');
  else if (totals.done / totals.tasks < 0.5) tips.push('Less than half of your tasks were finished. Try planning fewer, shorter tasks.');
  if (!habits.length) tips.push('Add one tiny habit, such as reading for 10 minutes.');
  if (!totals.lessons) tips.push('Complete one daily lesson this week.');
  if (!tips.length) tips.push('Good week. Raise one goal slightly and keep the routine.');
  res.json({ days, totals, score, tips, study: progressFor(uid, today) });
});
