import { useEffect, useState } from 'react';
import { api, useData, useApp } from '../lib.js';
import { notify } from '../hooks/useReminders.js';
import { audioReady, playSound, saveCustomSound, stopSound, SOUNDS } from '../lib/sound.js';
import CommandConfirm from '../components/CommandConfirm.jsx';
import { DAY_NAMES } from './Today.jsx';
import { ActionButton, Card, Form, Loading, Page, Toggle } from '../components/ui.jsx';

const sameDays = (a = [], b = []) => [...a].sort().join() === [...b].sort().join();
const keyBytes = (s) => Uint8Array.from(atob((s + '==='.slice((s.length + 3) % 4)).replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

export default function Alarms() {
  const alarms = useData('/life/alarms');
  const devices = useData('/devices', 5000);
  const commands = useData('/commands', 3000);
  const computers = (devices.data || []).filter((d) => d.capabilities.actions?.includes('set_alarm'));
  const save = async (path, method, body) => { await api(path, { method, body }); await alarms.reload(); };
  // Alarms that Windows still holds but that were deleted in the app.
  const orphans = computers.flatMap((d) => (d.info.alarms || []).filter((o) => alarms.data && !alarms.data.some((a) => a.id === o.id)).map((o) => ({ ...o, device: d })));
  const pending = (commands.data || []).filter((c) => c.action.endsWith('_alarm') && c.status === 'awaiting_confirmation');

  return (
    <Page title="Alarms & Notifications" subtitle="NOVA only calls a system alarm active after your computer confirms it.">
      <Permissions />
      {pending.length > 0 && <Card title="Waiting for your confirmation">{pending.map((c) => <CommandConfirm key={c.id} command={c} onDone={commands.reload} />)}</Card>}
      {!alarms.data ? <Card><Loading {...alarms} retry={alarms.reload} /></Card> : (
        <div className="grid">
          {alarms.data.map((a) => <Alarm key={a.id} alarm={a} computers={computers} commands={commands} save={save} />)}
          <Card title="New alarm">
            <Form onSubmit={(v) => save('/life/alarms', 'POST', v)}>
              <div className="two"><label>Label<input name="label" required maxLength={60} defaultValue="Alarm" /></label><label>Time<input name="time" type="time" required /></label></div>
              <button className="btn primary">Add alarm</button>
            </Form>
          </Card>
        </div>
      )}
      {orphans.map((o) => (
        <Card key={`${o.device.id}-${o.id}`} className="notice">
          <p>{o.device.name} still has an alarm at {o.time} that you deleted here.</p>
          <ActionButton run={async () => { await api(`/devices/${o.device.id}/commands`, { method: 'POST', body: { action: 'remove_alarm', args: { alarmId: o.id } } }); commands.reload(); }}>Remove from computer</ActionButton>
        </Card>
      ))}
      <Card title="On your Android phone">
        <p className="muted">A web app cannot create or check an alarm in the Android Clock app, so NOVA never shows one as active. Set your 5:00 AM alarm in the Clock app as a backup. Notifications below can reach the phone while NOVA is closed, but they are not alarms and may arrive late.</p>
      </Card>
    </Page>
  );
}

function Alarm({ alarm: a, computers, commands, save }) {
  const [testing, setTesting] = useState(false);
  useEffect(() => () => stopSound(), []);
  const send = async (device, action) => { await api(`/devices/${device.id}/commands`, { method: 'POST', body: { action, args: { alarmId: a.id } } }); await commands.reload(); };
  const test = async () => {
    if (testing) { stopSound(); setTesting(false); return; }
    setTesting(true); await playSound(a.sound); setTimeout(() => { stopSound(); setTesting(false); }, 4000);
  };
  return (
    <Card title={a.label} action={<small className="pill">{a.kind === 'wake' ? 'wake-up' : 'alarm'}</small>}>
      <div className="form">
        <label>Time<input type="time" defaultValue={a.time} key={a.time} onBlur={(e) => e.target.value && e.target.value !== a.time && save(`/life/alarms/${a.id}`, 'PATCH', { time: e.target.value })} /></label>
        <fieldset className="days"><legend>Days</legend>{DAY_NAMES.map((n, i) => (
          <button key={n} type="button" aria-pressed={a.days.includes(i)} disabled={a.days.length === 1 && a.days[0] === i}
            onClick={() => save(`/life/alarms/${a.id}`, 'PATCH', { days: a.days.includes(i) ? a.days.filter((d) => d !== i) : [...a.days, i] })}>{n}</button>
        ))}</fieldset>
        <label>Sound<select value={a.sound} onChange={(e) => save(`/life/alarms/${a.id}`, 'PATCH', { sound: e.target.value })}>{SOUNDS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
        {a.sound === 'custom' && <label>Sound file for this device<input type="file" accept="audio/*" onChange={async (e) => { const f = e.target.files[0]; if (f) await saveCustomSound(f).then(() => alert('Saved on this device.')).catch((err) => alert(err.message)); }} /></label>}
        <Toggle label="Ring while NOVA is open" hint="The page must stay open and awake." checked={a.enabled} onChange={(v) => save(`/life/alarms/${a.id}`, 'PATCH', { enabled: v })} />
        <div className="row">
          <button className="btn" onClick={test}>{testing ? '■ Stop' : '▶ Test sound'}</button>
          <ActionButton className="btn danger" run={async () => { if (window.confirm(`Delete "${a.label}"?`)) await save(`/life/alarms/${a.id}`, 'DELETE'); }}>Delete</ActionButton>
        </div>
        <h3>Computer alarm (Windows)</h3>
        {!computers.length && <p className="muted">Pair a Windows computer in Devices for an alarm that rings without the browser.</p>}
        {computers.map((d) => {
          const os = (d.info.alarms || []).find((o) => o.id === a.id);
          const matches = os && os.enabled && os.nextRun && os.time === a.time && sameDays(os.days, a.days);
          const failed = (commands.data || []).find((c) => c.deviceId === d.id && c.args.alarmId === a.id);
          const status = !d.online ? 'Computer offline: status unknown' : !d.info.alarms ? 'Not confirmed' : matches ? `Active: Windows confirmed, next ${os.nextRun.replace('T', ' ').slice(0, 16)}` : os ? `Computer still has ${os.time}; update it` : 'Not set on this computer';
          return (
            <div key={d.id} className="confirm">
              <span><span className={`dot ${d.online && matches ? 'online' : 'offline'}`} /> <strong>{d.name}</strong>: {status}</span>
              {failed?.status === 'failed' && <small className="error-inline">{failed.result?.message}</small>}
              <div className="row">
                <ActionButton disabled={!d.online} run={() => send(d, 'set_alarm')}>{os ? 'Update' : 'Set on computer'}</ActionButton>
                {os && <ActionButton disabled={!d.online} run={() => send(d, 'remove_alarm')}>Remove</ActionButton>}
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
}

function Permissions() {
  const { toast } = useApp();
  const supported = typeof Notification !== 'undefined';
  const [permission, setPermission] = useState(supported ? Notification.permission : 'unsupported');
  const [push, setPush] = useState(false);
  const canPush = supported && 'serviceWorker' in navigator && 'PushManager' in window;
  useEffect(() => { navigator.serviceWorker?.getRegistration().then((r) => r?.pushManager?.getSubscription()).then((s) => setPush(Boolean(s))).catch(() => {}); }, []);

  const allow = async () => {
    const p = await Notification.requestPermission();
    setPermission(p);
    if (p === 'granted') await notify('NOVA AI', 'Notifications are on.', 'welcome');
  };
  const enablePush = async () => {
    const reg = await navigator.serviceWorker.getRegistration();
    if (!reg) throw new Error('Background notifications need the built app (npm run build) on https or localhost.');
    const { publicKey } = await api('/life/push');
    const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) });
    await api('/life/push', { method: 'POST', body: { subscription: sub.toJSON(), tz: Intl.DateTimeFormat().resolvedOptions().timeZone } });
    setPush(true); toast('Background reminders are on for this device.');
  };
  const disablePush = async () => {
    const reg = await navigator.serviceWorker.getRegistration();
    await (await reg?.pushManager.getSubscription())?.unsubscribe();
    await api('/life/push', { method: 'DELETE' });
    setPush(false);
  };

  return (
    <Card title="Permissions on this device">
      <ul className="list">
        <li><span>Notifications</span>{permission === 'default' ? <ActionButton run={allow}>Allow</ActionButton> : <small>{permission === 'granted' ? '✓ Allowed' : permission === 'denied' ? 'Blocked in browser settings' : 'Not supported here'}</small>}</li>
        <li><span>Reminders while NOVA is closed<small className="block">Sends your reminder titles through your browser's push service.</small></span>
          {!canPush || permission !== 'granted' ? <small>{canPush ? 'Allow notifications first' : 'Not supported here'}</small> : push ? <ActionButton run={disablePush}>Turn off (all devices)</ActionButton> : <ActionButton run={enablePush}>Turn on</ActionButton>}</li>
        <li><span>Alarm sound in this tab</span><small>{audioReady() ? '✓ Ready' : 'Tap anywhere once to allow sound'}</small></li>
      </ul>
    </Card>
  );
}
