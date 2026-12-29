/** Desktop notifications for the schedule, only if the user shares it with this computer. */
import { spawn } from 'node:child_process';

// Title and text are passed through environment variables, so they are never parsed as code.
const TOAST = `Add-Type -AssemblyName System.Windows.Forms,System.Drawing
$n = New-Object System.Windows.Forms.NotifyIcon
$n.Icon = [System.Drawing.SystemIcons]::Information
$n.Visible = $true
$n.ShowBalloonTip(10000, 'NOVA AI', $env:NOVA_TEXT, 'Info')
Start-Sleep -Seconds 10
$n.Dispose()`;

function show(text) {
  console.log(`\n*** NOVA: ${text} ***\n`);
  if (process.platform !== 'win32') return;
  spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-Command', TOAST], { env: { ...process.env, NOVA_TEXT: text }, stdio: 'ignore', windowsHide: true }).on('error', () => {});
}

export function createReminders({ lang = 'ne', notify = show } = {}) {
  const seen = new Set();
  return {
    check(schedule, now = new Date()) {
      const minutes = now.getHours() * 60 + now.getMinutes();
      for (const t of schedule || []) {
        if (t.status !== 'pending' || !t.time || t.remind < 0) continue;
        const late = minutes - (Number(t.time.slice(0, 2)) * 60 + Number(t.time.slice(3)) - t.remind);
        const key = `${t.id}:${t.date}:${t.time}`;
        if (late >= 0 && late < 5 && !seen.has(key)) { seen.add(key); notify(`${(lang === 'ne' && t.titleNe) || t.title} · ${t.time}`); }
      }
    },
  };
}
