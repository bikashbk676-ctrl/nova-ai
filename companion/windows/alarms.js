/** Windows alarms through Task Scheduler. An alarm is reported only after Windows confirms it. */
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';

const powershell = (args) => new Promise((resolve, reject) => {
  execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', ...args], { timeout: 30000, windowsHide: true },
    (error, stdout, stderr) => (error ? reject(new Error(String(stderr || error.message).split('\n')[0].slice(0, 200))) : resolve(stdout.trim())));
});

export function createAlarms({ dir, customSound, run = powershell }) {
  const script = path.join(dir, 'alarm.ps1');
  const store = path.join(dir, 'alarms');
  const file = (id) => path.join(store, `${id}.json`);
  const call = async (mode, inputFile) => JSON.parse(await run(['-File', script, '-Mode', mode, ...(inputFile ? ['-InputFile', inputFile] : [])]) || '[]');
  const validId = (v) => { if (!Number.isSafeInteger(v) || v < 1) throw new Error('Invalid alarm.'); return v; };
  let cache = null, cachedAt = 0;

  return {
    async set({ alarmId, time, days, label, sound }) {
      const id = validId(alarmId);
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new Error('Invalid alarm time.');
      if (!Array.isArray(days) || !days.length || !days.every((d) => Number.isInteger(d) && d >= 0 && d <= 6)) throw new Error('Invalid alarm days.');
      fs.mkdirSync(store, { recursive: true });
      // The byte-order mark makes Windows PowerShell read Nepali labels correctly.
      fs.writeFileSync(file(id), '\ufeff' + JSON.stringify({ id, time, days, label: String(label || 'Alarm').slice(0, 60), sound: ['sunrise', 'bells', 'pulse', 'birds', 'custom'].includes(sound) ? sound : 'sunrise', customSound: customSound || '' }));
      const confirmed = await call('set', file(id));
      cache = null;
      return { message: `Windows confirmed the alarm. Next: ${confirmed.nextRun.replace('T', ' ')}.` };
    },
    async remove(alarmId) {
      const id = validId(alarmId);
      fs.mkdirSync(store, { recursive: true });
      if (!fs.existsSync(file(id))) fs.writeFileSync(file(id), JSON.stringify({ id }));
      await call('remove', file(id));
      fs.rmSync(file(id), { force: true });
      cache = null;
      return { message: 'Windows removed the alarm.' };
    },
    /** What the operating system currently holds, refreshed at most once a minute. */
    async list() {
      if (cache && Date.now() - cachedAt < 60000) return cache;
      try { cache = [await call('list')].flat(); cachedAt = Date.now(); } catch (e) { console.log('Could not read Windows alarms:', e.message); cache = null; }
      return cache ?? undefined;
    },
  };
}
