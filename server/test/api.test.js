import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nova-'));
process.env.DB_PATH = path.join(dir, 'test.db');
process.env.AI_API_KEY = '';
const { app } = await import('../src/app.js');

let server, base;
before(async () => { server = app.listen(0); await new Promise((r) => server.once('listening', r)); base = `http://127.0.0.1:${server.address().port}/api`; });
after(() => { server.close(); fs.rmSync(dir, { recursive: true, force: true }); });

async function call(method, url, body, headers = {}) {
  const res = await fetch(base + url, { method, headers: { ...(body && { 'content-type': 'application/json' }), ...headers }, body: body && JSON.stringify(body) });
  const type = res.headers.get('content-type') || '';
  return { status: res.status, cookie: res.headers.get('set-cookie')?.split(';')[0], data: type.includes('json') ? await res.json() : await res.text() };
}
const user = async (email) => ({ cookie: (await call('POST', '/auth/register', { name: 'Test', email, password: 'password123' })).cookie });
const date = '2026-12-29';

test('auth is required and passwords are checked', async () => {
  assert.equal((await call('GET', '/tasks')).status, 401);
  await user('a@example.com');
  assert.equal((await call('POST', '/auth/login', { email: 'a@example.com', password: 'wrongpass' })).status, 401);
  assert.equal((await call('POST', '/auth/register', { name: 'x', email: 'b@example.com', password: 'short' })).status, 400);
});

test('tasks repeat, toggle, export, and stay private to their owner', async () => {
  const me = await user('c@example.com'), other = await user('d@example.com');
  const t = (await call('POST', '/tasks', { title: 'Read', date, time: '18:00', repeat: 'daily' }, me)).data;
  await call('POST', `/tasks/${t.id}/toggle`, { date }, me);
  const week = (await call('GET', `/tasks?from=${date}&days=7`, null, me)).data;
  assert.equal(week.length, 7);
  assert.equal(week.filter((x) => x.completed).length, 1);
  assert.equal((await call('PATCH', `/tasks/${t.id}`, { title: 'hack' }, other)).status, 404);
  const ics = (await call('GET', '/calendar/export', null, me)).data;
  assert.match(ics, /RRULE:FREQ=DAILY/);
  assert.equal((await call('POST', '/calendar/import', { ics }, other)).data.imported, 1);
});

test('quiz hides answers, scores, and updates progress', async () => {
  const me = await user('e@example.com');
  const quiz = (await call('POST', '/study/quiz', { subject: 'math' }, me)).data;
  assert.equal(quiz.questions.length, 5);
  assert.equal(quiz.questions[0].answer, undefined);
  const result = (await call('POST', `/study/quiz/${quiz.id}/submit`, { answers: [0, 0, 0, 0, 0], date }, me)).data;
  assert.equal(result.total, 5);
  const progress = (await call('GET', `/study/progress?date=${date}`, null, me)).data;
  assert.equal(progress.subjects.find((s) => s.key === 'math').quizzes, 1);
});

test('chat without a key explains itself; memory needs approval', async () => {
  const me = await user('f@example.com');
  const r = await call('POST', '/chat', { message: 'hello', date }, me);
  assert.equal(r.status, 503);
  assert.match(r.data.error, /AI_API_KEY/);
  const mem = (await call('POST', '/chat', { message: 'remember that I like tea', date }, me)).data;
  assert.equal(mem.suggestion, 'I like tea');
  assert.equal((await call('GET', '/memories', null, me)).data.length, 0);
});

test('device actions need an allowlist and confirmation', async () => {
  const me = await user('g@example.com'), other = await user('h@example.com');
  const { code } = (await call('POST', '/devices/pairing-code', {}, me)).data;
  const { token } = (await call('POST', '/agent/pair', { code, name: 'PC', platform: 'windows' })).data;
  assert.equal((await call('POST', '/agent/pair', { code, name: 'PC', platform: 'windows' })).status, 403, 'code is single use');
  const auth = { authorization: `Bearer ${token}` };
  const poll = () => call('POST', '/agent/poll', { info: {}, capabilities: { actions: ['open_app', 'list_files'], apps: [{ id: 'notepad', name: 'Notepad' }], folders: ['/shared'] } }, auth);
  await poll();
  const [device] = (await call('GET', '/devices', null, me)).data;
  const send = (action, args, who = me) => call('POST', `/devices/${device.id}/commands`, { action, args }, who);
  assert.equal((await send('open_app', { app: 'cmd' })).status, 403);
  assert.equal((await send('run_shell', {})).status, 400);
  assert.equal((await send('list_files', { folder: '/etc' })).status, 403);
  assert.equal((await send('open_app', { app: 'notepad' }, other)).status, 404);
  const chat = (await call('POST', '/chat', { message: 'open notepad', date }, me)).data;
  assert.equal(chat.pending.status, 'awaiting_confirmation');
  assert.equal((await poll()).data.commands.length, 0, 'nothing runs before confirmation');
  assert.equal((await call('POST', `/commands/${chat.pending.id}/confirm`, {}, other)).status, 409);
  await call('POST', `/commands/${chat.pending.id}/confirm`, {}, me);
  assert.equal((await poll()).data.commands.length, 1);
  await call('PATCH', `/devices/${device.id}`, { disabled: ['open_app'] }, me);
  assert.equal((await send('open_app', { app: 'notepad' })).status, 403);
});
