import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createAlarms } from '../../companion/windows/alarms.js';
import { createReminders } from '../../companion/windows/reminders.js';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nova-pc-'));
const request = { alarmId: 3, time: '05:00', days: [0, 1], label: 'उठ्ने', sound: 'bells' };

test('an alarm succeeds only when Windows confirms it', async () => {
  const ok = createAlarms({ dir, run: async () => JSON.stringify({ id: 3, time: '05:00', nextRun: '2026-12-30T05:00:00', enabled: true }) });
  assert.match((await ok.set(request)).message, /Windows confirmed/);
  const bad = createAlarms({ dir, run: async () => { throw new Error('Access is denied.'); } });
  await assert.rejects(bad.set(request), /Access is denied/);
  assert.equal(await bad.list(), undefined, 'unknown is not reported as an empty list');
});

test('alarm input is validated before anything runs', async () => {
  let ran = 0;
  const a = createAlarms({ dir, run: async () => { ran++; return '[]'; } });
  await assert.rejects(a.set({ ...request, time: '5; calc' }));
  await assert.rejects(a.set({ ...request, alarmId: '../x' }));
  await assert.rejects(a.set({ ...request, days: [] }));
  assert.equal(ran, 0);
});

test('shared schedule reminds once, in Nepali', () => {
  const shown = [];
  const r = createReminders({ notify: (t) => shown.push(t) });
  const schedule = [{ id: 1, title: 'Lunch', titleNe: 'खाना', time: '12:30', date: '2026-12-29', remind: 0, status: 'pending' }];
  r.check(schedule, new Date(2026, 11, 29, 12, 31));
  r.check(schedule, new Date(2026, 11, 29, 12, 32));
  assert.deepEqual(shown, ['खाना · 12:30']);
});
