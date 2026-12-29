import { Router } from 'express';
import { items } from '../db.js';
import { requireUser } from '../auth.js';
import { aiConfigured, completeJson } from '../ai.js';
import { SUBJECTS, LESSONS, BANK } from '../content.js';
import { fail, text, isDate, dateOr, addDays, rateLimit, randomToken } from '../util.js';

export const study = Router();
study.use(['/study', '/exams'], requireUser);
const aiLimit = rateLimit(15, 60000, (r) => r.user.id);
const subjectOf = (s) => (Object.hasOwn(SUBJECTS, s) ? s : fail(400, 'Unknown subject.'));
const dayNumber = (date) => Math.floor(Date.parse(date) / 86400000);
const shuffle = (a) => a.map((v) => [Math.random(), v]).sort((x, y) => x[0] - y[0]).map((x) => x[1]);

study.get('/study/lesson', aiLimit, async (req, res) => {
  const subject = subjectOf(req.query.subject);
  const date = dateOr(req.query.date);
  const uid = req.user.id;
  let lesson = items.list(uid, 'lesson').find((l) => l.subject === subject && l.date === date);
  if (!lesson && aiConfigured()) {
    try {
      const past = items.list(uid, 'lesson').filter((l) => l.subject === subject).slice(-30).map((l) => l.title);
      const out = await completeJson('You write short daily lessons for a student in Nepal.',
        `Subject: ${SUBJECTS[subject]}. Do not repeat these topics: ${past.join(', ') || 'none'}. JSON keys: title, explanation (under 150 words, simple English), nepali (one-line Nepali summary), practice (one exercise).`);
      if (out.title && out.explanation) lesson = items.add(uid, 'lesson', { subject, date, source: 'ai', title: String(out.title), explanation: String(out.explanation), nepali: String(out.nepali || ''), practice: String(out.practice || '') });
    } catch (e) { console.error('Lesson generation failed:', e.message); }
  }
  if (!lesson) {
    const [title, explanation, nepali, practice] = LESSONS[subject][dayNumber(date) % LESSONS[subject].length];
    lesson = { subject, date, source: 'built-in', title, explanation, nepali, practice };
  }
  lesson.completed = items.list(uid, 'lessondone').some((d) => d.subject === subject && d.date === date);
  res.json(lesson);
});

study.post('/study/lesson/complete', (req, res) => {
  const subject = subjectOf(req.body.subject);
  const date = isDate(req.body.date) ? req.body.date : fail(400, 'Date required.');
  const uid = req.user.id;
  if (!items.list(uid, 'lessondone').some((d) => d.subject === subject && d.date === date)) items.add(uid, 'lessondone', { subject, date, title: text(req.body.title, 'Title', 200, false) });
  res.json({ ok: true });
});

function mathQuestion() {
  const n = (max) => 2 + Math.floor(Math.random() * max);
  const a = n(12), b = n(12), x = n(10);
  const kinds = [
    [`What is ${a} × ${b}?`, a * b, `${a} groups of ${b}.`],
    [`Solve: ${a}x + ${b} = ${a * x + b}. x = ?`, x, `Subtract ${b}, then divide by ${a}.`],
    [`What is ${a * 5}% of 200?`, a * 10, '1% of 200 is 2.'],
    [`Perimeter of a ${a} by ${b} rectangle?`, 2 * (a + b), '2 × (length + width).'],
  ];
  const [q, answer, why] = kinds[Math.floor(Math.random() * kinds.length)];
  const options = new Set([answer]);
  while (options.size < 4) options.add(Math.max(1, answer + Math.floor(Math.random() * 15) - 7));
  return [q, [answer, ...[...options].filter((o) => o !== answer)].map(String), why];
}

// Answers stay on the server until the quiz is submitted. In each source item, option 0 is correct.
const openQuizzes = new Map();
study.post('/study/quiz', aiLimit, async (req, res) => {
  const subject = subjectOf(req.body.subject);
  const topic = text(req.body.topic, 'Topic', 100, false);
  let source, origin = 'built-in';
  if (topic) {
    const out = await completeJson('You write accurate multiple-choice quizzes.',
      `5 questions on "${topic}" (${SUBJECTS[subject]}). JSON: {"questions":[{"q":"","options":["correct answer first","wrong","wrong","wrong"],"why":""}]}`);
    source = (out.questions || []).filter((x) => x.q && Array.isArray(x.options) && x.options.length >= 2).slice(0, 10).map((x) => [String(x.q), x.options.slice(0, 4).map(String), String(x.why || '')]);
    if (!source.length) fail(502, 'The AI did not return usable questions. Try again.');
    origin = 'ai';
  } else source = subject === 'math' ? Array.from({ length: 5 }, mathQuestion) : shuffle(BANK[subject]).slice(0, 5);

  const questions = source.map(([q, options, why]) => {
    const mixed = shuffle(options);
    return { q, options: mixed, answer: mixed.indexOf(options[0]), why };
  });
  const id = randomToken().slice(0, 16);
  if (openQuizzes.size > 1000) openQuizzes.clear();
  openQuizzes.set(id, { uid: req.user.id, subject, topic, questions });
  res.json({ id, origin, questions: questions.map(({ q, options }) => ({ q, options })) });
});

study.post('/study/quiz/:id/submit', (req, res) => {
  const quiz = openQuizzes.get(req.params.id);
  if (!quiz || quiz.uid !== req.user.id) fail(404, 'This quiz has expired. Start a new one.');
  const answers = Array.isArray(req.body.answers) ? req.body.answers : [];
  const results = quiz.questions.map((q, i) => ({ correct: answers[i] === q.answer, answer: q.answer, why: q.why }));
  const score = results.filter((r) => r.correct).length;
  items.add(req.user.id, 'attempt', { subject: quiz.subject, topic: quiz.topic, score, total: results.length, date: dateOr(req.body.date) });
  openQuizzes.delete(req.params.id);
  res.json({ score, total: results.length, results });
});

export function progressFor(uid, today) {
  const attempts = items.list(uid, 'attempt');
  const done = items.list(uid, 'lessondone');
  const subjects = Object.entries(SUBJECTS).map(([key, label]) => {
    const a = attempts.filter((x) => x.subject === key);
    const correct = a.reduce((n, x) => n + x.score, 0), total = a.reduce((n, x) => n + x.total, 0);
    return { key, label, lessons: done.filter((d) => d.subject === key).length, quizzes: a.length, accuracy: total ? Math.round((correct / total) * 100) : null };
  });
  const active = new Set([...attempts, ...done].map((x) => x.date));
  let streak = 0;
  for (let d = active.has(today) ? today : addDays(today, -1); active.has(d); d = addDays(d, -1)) streak++;
  const weak = [...subjects].sort((a, b) => (a.accuracy ?? -1) - (b.accuracy ?? -1) || a.lessons - b.lessons);
  const recommendations = weak.map((s) => ({
    subject: s.key,
    text: s.accuracy === null ? `Take your first ${s.label} quiz to find your level.`
      : s.accuracy < 60 ? `${s.label}: accuracy is ${s.accuracy}%. Review a lesson, then retry a quiz.`
      : s.accuracy < 85 ? `${s.label}: ${s.accuracy}% so far. One more quiz will sharpen it.`
      : `${s.label} is strong (${s.accuracy}%). Try an AI quiz on a harder topic.`,
  }));
  return { subjects, streak, recommendations };
}
study.get('/study/progress', (req, res) => res.json(progressFor(req.user.id, dateOr(req.query.date))));

study.get('/exams', (req, res) => res.json(items.list(req.user.id, 'exam').sort((a, b) => a.date.localeCompare(b.date))));
study.post('/exams', (req, res) => {
  const date = isDate(req.body.date) ? req.body.date : fail(400, 'Exam date is required.');
  const topics = text(req.body.topics, 'Topics', 800).split(/[,\n]/).map((t) => t.trim()).filter(Boolean).slice(0, 30);
  res.status(201).json(items.add(req.user.id, 'exam', { name: text(req.body.name, 'Exam name', 100), date, topics, planned: false }));
});
study.delete('/exams/:id', (req, res) => { items.remove(req.user.id, 'exam', req.params.id) || fail(404, 'Not found.'); res.json({ ok: true }); });

/** Spreads exam topics over the days left (then a revision day) as timetable tasks. */
study.post('/exams/:id/plan', (req, res) => {
  const exam = items.get(req.user.id, 'exam', req.params.id) || fail(404, 'Exam not found.');
  if (exam.planned) fail(409, 'This exam is already in your timetable.');
  const today = dateOr(req.body.date);
  const days = Math.round((Date.parse(exam.date) - Date.parse(today)) / 86400000);
  if (days < 1) fail(400, 'The exam date must be after today.');
  const work = days > 1 ? [...exam.topics.map((t) => `Study: ${t}`), `Revise all topics: ${exam.name}`] : [`Revise all topics: ${exam.name}`];
  work.forEach((title, i) => {
    const offset = i === work.length - 1 ? days - 1 : Math.floor((i * Math.max(1, days - 1)) / Math.max(1, work.length - 1));
    items.add(req.user.id, 'task', { title: title.slice(0, 120), date: addDays(today, offset), time: '18:00', repeat: 'none', duration: 45, remind: 10, category: 'exam', done: [] });
  });
  items.update(req.user.id, 'exam', exam.id, { planned: true });
  res.json({ added: work.length });
});
