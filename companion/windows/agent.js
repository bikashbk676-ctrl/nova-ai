/**
 * NOVA AI desktop companion (Windows; also runs on macOS/Linux).
 * Visible terminal program: close the window to cut all access.
 * It only does what config.json allows. It never runs arbitrary commands.
 *
 *   node agent.js pair http://localhost:8787 CODE
 *   node agent.js
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline/promises';
import { spawn } from 'node:child_process';
import { createAlarms } from './alarms.js';
import { createReminders } from './reminders.js';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const configPath = path.join(here, 'config.json');
const statePath = path.join(here, 'device.json');
if (!fs.existsSync(configPath)) fs.copyFileSync(path.join(here, 'config.example.json'), configPath);
const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
const expand = (p) => p.replace(/^~(?=$|[\\/])/, os.homedir());
const folders = (config.folders || []).map(expand).filter((f) => fs.existsSync(f));
const apps = config.apps || [];

const api = async (server, route, body, token) => {
  const res = await fetch(`${server}/api${route}`, { method: 'POST', headers: { 'content-type': 'application/json', ...(token && { authorization: `Bearer ${token}` }) }, body: JSON.stringify(body), signal: AbortSignal.timeout(15000) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || `Server error ${res.status}`), { status: res.status });
  return data;
};

// Alarms need Windows Task Scheduler, so they are only offered there.
const actions = (config.actions || []).filter((a) => process.platform === 'win32' || !a.endsWith('_alarm'));
const [mode, serverArg, code] = process.argv.slice(2);
if (mode === 'pair') {
  if (!serverArg || !code) { console.log('Usage: node agent.js pair <server-url> <code>'); process.exit(1); }
  const server = serverArg.replace(/\/$/, '');
  if (!server.startsWith('https://') && !/^http:\/\/(localhost|127\.0\.0\.1)(:|$)/.test(server)) { console.log('Use https:// for any server that is not on this computer.'); process.exit(1); }
  const { token } = await api(server, '/agent/pair', { code, name: os.hostname(), platform: process.platform === 'win32' ? 'windows' : process.platform });
  fs.writeFileSync(statePath, JSON.stringify({ server, token }), { mode: 0o600 });
  console.log('Paired. Now run: node agent.js');
  process.exit(0);
}
if (!fs.existsSync(statePath)) { console.log('Not paired yet. In NOVA AI open Devices, get a code, then run: node agent.js pair <server-url> <code>'); process.exit(1); }
const { server, token } = JSON.parse(fs.readFileSync(statePath, 'utf8'));

/** Resolve a file inside a shared folder; symlinks that escape the folder are refused. */
function safeFile(folder, name) {
  if (!folders.includes(folder) || path.basename(name) !== name) throw new Error('Not allowed.');
  const full = fs.realpathSync(path.join(folder, name));
  if (path.dirname(full) !== fs.realpathSync(folder) || !fs.statSync(full).isFile()) throw new Error('Not allowed.');
  return full;
}
// Arguments are passed as an array (no shell), so names cannot inject commands.
const launch = (command, args = []) => new Promise((resolve, reject) => {
  const child = spawn(command, args, { detached: true, stdio: 'ignore' });
  child.once('error', reject);
  child.once('spawn', () => { child.unref(); resolve(); });
});
const openWithDefault = (target) => process.platform === 'win32' ? launch('explorer.exe', [target]) : launch(process.platform === 'darwin' ? 'open' : 'xdg-open', [target]);
const BLOCKED = /\.(exe|bat|cmd|com|scr|msi|ps1|vbs|js|jse|wsf|hta|lnk|reg|jar|sh|app|desktop|url)$/i;

async function askLocally(question) {
  if (!process.stdin.isTTY) return false;
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  try { return /^y(es)?$/i.test(await rl.question(`${question} [y/N] `, { signal: AbortSignal.timeout(30000) })); }
  catch { console.log(' (no answer, refused)'); return false; }
  finally { rl.close(); }
}

const alarms = createAlarms({ dir: here, customSound: config.alarmSound && expand(config.alarmSound) });
const reminders = createReminders({ lang: config.reminderLanguage });

async function run({ action, args }) {
  if (!actions.includes(action)) throw new Error('This action is turned off on the computer.');
  if ((config.confirmOnThisComputer || []).includes(action) && !(await askLocally(`NOVA wants to: ${action} ${JSON.stringify(args)}. Allow?`))) throw new Error('Refused on the computer.');
  if (action === 'open_app') {
    const entry = apps.find((a) => a.id === args.app);
    if (!entry) throw new Error('App is not allowed.');
    await launch(entry.command, entry.args || []);
    return { message: `Opened ${entry.name}.` };
  }
  if (action === 'open_url') {
    const url = new URL(args.url);
    if (!['http:', 'https:'].includes(url.protocol)) throw new Error('Link type not allowed.');
    await openWithDefault(url.href);
    return { message: 'Opened the link.' };
  }
  if (action === 'list_files') {
    if (!folders.includes(args.folder)) throw new Error('Folder is not shared.');
    const files = fs.readdirSync(args.folder, { withFileTypes: true }).filter((e) => e.isFile() && !e.name.startsWith('.')).map((e) => e.name).slice(0, 200);
    return { message: `${files.length} file(s).`, files };
  }
  if (action === 'open_file') {
    const full = safeFile(args.folder, args.name);
    if (BLOCKED.test(full)) throw new Error('Programs and scripts cannot be opened from NOVA.');
    await openWithDefault(full);
    return { message: `Opened ${args.name}.` };
  }
  if (action === 'trash_file') {
    const full = safeFile(args.folder, args.name);
    const trash = path.join(args.folder, '.nova-trash');
    fs.mkdirSync(trash, { recursive: true });
    fs.renameSync(full, path.join(trash, `${Date.now()}-${args.name}`));
    return { message: `Moved ${args.name} to .nova-trash (you can restore it).` };
  }
  if (action === 'set_alarm') return alarms.set(args);
  if (action === 'remove_alarm') return alarms.remove(args.alarmId);
  if (action === 'notify') { console.log(`\n*** NOVA: ${args.message} ***\n`); return { message: 'Shown in the companion window.' }; }
  throw new Error('Unsupported action.');
}

const info = () => ({ os: `${os.type()} ${os.release()}`, cpu: os.cpus()[0]?.model, memoryGB: Math.round(os.totalmem() / 1e9), freeMemoryGB: Number((os.freemem() / 1e9).toFixed(1)), uptimeHours: Math.round(os.uptime() / 3600) });
const capabilities = { actions, apps: apps.map(({ id, name, aliases }) => ({ id, name, aliases })), folders };

console.log(`NOVA companion connected to ${server}\nAllowed actions: ${actions.join(', ')}\nShared folders: ${folders.join(', ') || 'none'}\nPress Ctrl+C to disconnect.`);
for (;;) {
  try {
    const d = new Date();
    const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const osAlarms = actions.includes('set_alarm') ? await alarms.list() : undefined;
    const { commands, schedule } = await api(server, '/agent/poll', { info: { ...info(), alarms: osAlarms }, capabilities, date }, token);
    await reminders.check(schedule, d);
    for (const command of commands) {
      let result;
      try { result = { ok: true, ...(await run(command)) }; } catch (e) { result = { ok: false, message: e.message }; }
      console.log(`${new Date().toLocaleTimeString()}  ${command.action}: ${result.message}`);
      await api(server, '/agent/result', { id: command.id, ...result }, token);
    }
  } catch (e) {
    if (e.status === 401) { console.log('This computer was unpaired. Stopping.'); fs.rmSync(statePath, { force: true }); process.exit(0); }
    console.log('Connection problem:', e.message);
  }
  await new Promise((r) => setTimeout(r, 4000));
}
