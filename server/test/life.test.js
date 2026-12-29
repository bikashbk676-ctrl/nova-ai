import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nova-life-'));
// A stand-in AI service so the English teacher can be tested without a real key.
let lastRequest;
const fake = http.createServer((req, res) => {
  let body = '';
  req.on('data', (c) => { body += c; });
  req.on('end', () => {
    lastRequest = body && JSON.parse(body);
    const content = lastRequest?.messages?.[0]?.content?.includes('spoken-English teacher') ? 'Nice! What did you buy? <fix>I goed | I went | go को भूतकाल went हो</fix>' : 'not json';
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({ choices: [{ message: { content } }] }));
  });
});
await new Promise((r) => fake.listen(0, r));
Object.assign(process.env, { DB_PATH: path.join(dir, 't.db'), AI_PROVIDER: 'openai', AI_API_KEY: 'test', AI_MODEL: 'test', AI_BASE_URL: `http://127.0.0.1:${fake.address().port}` });
const { app } = await import('../src/app.js');
const { sendDue, dueReminders, localNow } = await import('../src/push.js');
const { generateRoutine, reorganize, sleepInfo, DEFAULT_PROFILE, toMin } = await import('../src/schedule.js');

let server, base;
before(async () => { server = app.listen(0); await new Promise((r) => server.once('listening', r)); base = `http://127.0.0.1:${server.address().port}/api`; });
after(() => { server.close(); fake.close(); fs.rmSync(dir, { recursive: true, force: true }); });
async function call(method, url, body, who = {}) {
  const res = await fetch(base + url, { method, headers: { ...(body && { 'content-type': 'application/json' }), ...who }, body: body && JSON.stringify(body) });
  return { status: res.status, cookie: res.headers.get('set-cookie')?.split(';')[0], data: await res.json() };
}
let n = 0;
const user = async () => ({ cookie: (await call('POST', '/auth/register', { name: 'Sita', email: `l${n++}@example.com`, password: 'password123' })).cookie });
const date = '2026-12-29'; // Tuesday, a college day
const tasks = async (me, d = date) => (await call('GET', `/tasks?from=${d}`, null, me)).data;
const setup = async () => { const me = await user(); await call('POST', '/life/routine', { date }, me); return me; };

test('default day matches the requested timetable and keeps 8.5 hours of sleep', () => {
  const day = generateRoutine(DEFAULT_PROFILE).blocks.filter((b) => b.days.includes(2));
  const at = Object.fromEntries(day.map((b) => [b.key, b.time]));
  assert.deepEqual([at.wake, at.freshen, at.english, at.vocab, at.breakfast, at.commute, at.revision, at.homework, at.skill, at.workout, at.snacks, at.project, at.gaming, at.dinner, at.family, at.prepare, at.sleep],
    ['05:00', '05:15', '05:30', '05:50', '06:10', '06:30', '13:30', '14:30', '15:30', '16:00', '16:30', '17:00', '18:00', '19:00', '19:30', '20:00', '20:30']);
  assert.equal(day.find((b) => b.key === 'sleep').duration, 510);
  assert.equal(sleepInfo('05:00', '22:00').enough, false);
});

test('no timing choice overlaps blocks or cuts meals and sleep', () => {
  for (const collegeStart of ['06:00', '07:00', '10:00']) for (const collegeEnd of ['11:00', '14:00', '16:00', '17:00']) for (const bed of ['20:30', '22:00']) {
    const p = { ...DEFAULT_PROFILE, collegeStart, collegeEnd, bed };
    const { blocks, warnings } = generateRoutine(p);
    for (let d = 0; d < 7; d++) {
      const day = blocks.filter((b) => b.days.includes(d)).sort((a, b) => toMin(a.time) - toMin(b.time));
      day.forEach((b, i) => i && b.key !== 'commute' && assert.ok(toMin(b.time) >= toMin(day[i - 1].time) + day[i - 1].duration || warnings.length, `${collegeStart}-${collegeEnd} ${bed} day ${d}: ${b.key}`));
      for (const meal of ['breakfast', 'lunch', 'snacks', 'dinner']) assert.ok(day.find((b) => b.key === meal)?.duration >= 20, meal);
    }
  }
});

test('regenerating keeps hand edits and follows new college times', async () => {
  const me = await setup();
  const project = (await tasks(me)).find((t) => t.title.startsWith('Personal projects'));
  await call('PATCH', `/tasks/${project.id}`, { title: 'My game' }, me);
  await call('PUT', '/life/profile', { collegeEnd: '13:00' }, me);
  await call('POST', '/life/routine', { date }, me);
  const list = await tasks(me);
  assert.equal(list.find((t) => t.title === 'Lunch and rest').time, '13:30');
  assert.equal(list.filter((t) => t.title === 'My game').length, 1);
  assert.equal(list.filter((t) => t.title.startsWith('Personal projects')).length, 0);
  assert.equal(list.filter((t) => t.category === 'sleep').length, 1);
  // With no room left for it, the edited entry is kept and the user is told.
  await call('PUT', '/life/profile', { collegeEnd: '14:00' }, me);
  const { warnings } = (await call('POST', '/life/routine', { date }, me)).data;
  assert.match(warnings.join(), /My game/);
  assert.equal((await tasks(me)).filter((t) => t.title === 'My game').length, 1);
});

test('deleted routine entries stay deleted, and edits keep skip history', async () => {
  const me = await setup();
  const list = await tasks(me);
  const skill = list.find((t) => t.category === 'skill'), hw = list.find((t) => t.category === 'homework');
  await call('DELETE', `/tasks/${skill.id}`, undefined, me);
  await call('POST', `/life/activity/${hw.id}`, { date, action: 'skip' }, me);
  await call('PATCH', `/tasks/${hw.id}`, { title: 'Homework', time: '14:30', duration: 60 }, me);
  await call('PATCH', `/tasks/${hw.id}`, { time: '14:45' }, me);
  await call('POST', '/life/routine', { date }, me);
  const after = await tasks(me);
  assert.equal(after.filter((t) => t.category === 'skill').length, 0);
  assert.equal(after.find((t) => t.id === hw.id).status, 'skipped');
});

test('history keeps the old plan after a change', async () => {
  const me = await setup();
  await call('PUT', '/life/profile', { collegeEnd: '14:00' }, me);
  await call('POST', '/life/routine', { date: '2027-01-05' }, me);
  assert.equal((await tasks(me)).find((t) => t.title === 'Lunch and rest').time, '12:30');
  assert.equal((await tasks(me, '2027-01-05')).filter((t) => t.title === 'Lunch and rest').length, 1);
});

test('skip, postpone and catch up change only that day', async () => {
  const me = await setup();
  const hw = (await tasks(me)).find((t) => t.category === 'homework');
  const preview = (await call('POST', '/life/reorganize', { date, time: '15:45' }, me)).data;
  assert.equal(preview.applied, false);
  assert.equal((await tasks(me)).find((t) => t.id === hw.id).time, '14:30', 'preview changes nothing');
  await call('POST', '/life/reorganize', { date, time: '15:45', apply: true }, me);
  const after = await tasks(me);
  const moved = after.find((t) => t.id === hw.id);
  assert.ok(moved.status !== 'pending' || toMin(moved.time) >= toMin('15:45'));
  for (const t of after.filter((x) => ['meal', 'sleep', 'gaming'].includes(x.category))) assert.equal(t.changedToday, false);
  assert.equal((await tasks(me, '2026-12-30')).find((t) => t.id === hw.id).time, '14:30');
});

test('missed work never goes past wind-down', () => {
  const occ = [{ id: 1, category: 'homework', time: '14:00', duration: 60, status: 'pending' }];
  assert.deepEqual(reorganize(occ, toMin('19:50'), '20:30', 30).map((m) => m.action), ['tomorrow']);
});

test('English practice stores turns and corrections; empty sessions do not count', async () => {
  const me = await user();
  const empty = (await call('POST', '/life/english/session', { date, scenario: 'shopping' }, me)).data;
  assert.equal((await call('POST', `/life/english/session/${empty.id}/end`, {}, me)).data.seconds, 0);
  const s = (await call('POST', '/life/english/session', { date, scenario: 'shopping' }, me)).data;
  const turn = (await call('POST', `/life/english/session/${s.id}/turn`, { message: 'I goed to shop' }, me)).data;
  assert.equal(turn.reply, 'Nice! What did you buy?');
  assert.equal(turn.fixes[0].better, 'I went');
  assert.equal(lastRequest.messages[1].role, 'user', 'history starts with the student');
  const other = await user();
  assert.equal((await call('POST', `/life/english/session/${s.id}/turn`, { message: 'x' }, other)).status, 404);
  const view = (await call('GET', `/life/english?date=${date}`, null, me)).data;
  assert.equal(view.words.words.length, 5);
  assert.equal(view.words.source, 'built-in', 'bad AI output falls back');
  assert.equal(view.week.corrections.length, 1);
});

test('logs feed the daily report', async () => {
  const me = await setup();
  await call('POST', '/life/meals', { date, meal: 'lunch' }, me);
  await call('POST', '/life/workout', { date, status: 'rest' }, me);
  await call('POST', '/life/gaming/start', { date }, me);
  await call('POST', '/life/gaming/stop', { date }, me);
  await call('POST', '/life/sleep', { date, bed: '20:30', wake: '05:00' }, me);
  const hw = (await tasks(me)).find((t) => t.category === 'homework');
  await call('POST', `/life/activity/${hw.id}`, { date, action: 'postpone' }, me);
  const r = (await call('GET', `/life/report?date=${date}`, null, me)).data;
  assert.deepEqual(Object.keys(r.meals), ['lunch']);
  assert.equal(r.workout, 'rest');
  assert.deepEqual(r.tasks.postponed, ['Homework and assignments']);
  assert.ok(r.tomorrow.length > 10);
  assert.equal((await call('GET', `/life/sleep?date=${date}`, null, me)).data.average, 8.5);
});

test('computer alarms use stored values and need confirmation; schedule sharing is off by default', async () => {
  const me = await setup();
  const [alarm] = (await call('GET', '/life/alarms', null, me)).data;
  assert.equal(alarm.time, '05:00');
  const { code } = (await call('POST', '/devices/pairing-code', {}, me)).data;
  const auth = { authorization: `Bearer ${(await call('POST', '/agent/pair', { code, name: 'PC', platform: 'windows' })).data.token}` };
  const poll = () => call('POST', '/agent/poll', { date, info: {}, capabilities: { actions: ['set_alarm', 'remove_alarm'] } }, auth);
  assert.equal((await poll()).data.schedule, null);
  const [device] = (await call('GET', '/devices', null, me)).data;
  const cmd = (await call('POST', `/devices/${device.id}/commands`, { action: 'set_alarm', args: { alarmId: alarm.id, time: '23:59', label: '"; calc' } }, me)).data;
  assert.equal(cmd.status, 'awaiting_confirmation');
  assert.equal(cmd.args.time, '05:00');
  assert.equal(cmd.args.label, 'Morning alarm');
  const other = await user();
  const theirs = (await call('POST', '/life/alarms', { time: '09:00' }, other)).data;
  assert.equal((await call('POST', `/devices/${device.id}/commands`, { action: 'set_alarm', args: { alarmId: theirs.id } }, me)).status, 404);
  await call('PATCH', `/devices/${device.id}`, { shareSchedule: true }, me);
  assert.ok((await poll()).data.schedule.length > 10);
});

test('push reminders are sent once and only to real push services', async () => {
  const me = await setup();
  const keys = { p256dh: 'a', auth: 'b' };
  assert.equal((await call('POST', '/life/push', { tz: 'Asia/Kathmandu', subscription: { endpoint: 'https://localhost/x', keys } }, me)).status, 400);
  assert.equal((await call('POST', '/life/push', { tz: 'Asia/Kathmandu', subscription: { endpoint: 'https://fcm.googleapis.com/x', keys } }, me)).status, 201);
  assert.deepEqual(localNow('Asia/Kathmandu', new Date('2026-12-28T23:15:00Z')), { date, minutes: 300 });
  await call('POST', '/tasks', { title: 'Now', date: localNow('Asia/Kathmandu').date, time: new Date(Date.now() + 345 * 60000).toISOString().slice(11, 16), remind: 0 }, me);
  const sent = [];
  await sendDue(async (sub, payload) => sent.push(JSON.parse(payload)));
  const count = sent.length;
  await sendDue(async (sub, payload) => sent.push(payload));
  assert.ok(sent.some((p) => p.body?.startsWith('Now')));
  assert.equal(sent.length, count);
  const uid = (await call('GET', '/me', null, me)).data.id;
  assert.equal(dueReminders(uid, { date, minutes: 330 })[0].body, 'अंग्रेजी बोल्ने अभ्यास · 05:30');
});
