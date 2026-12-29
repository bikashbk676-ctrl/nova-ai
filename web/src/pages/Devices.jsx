import { useState } from 'react';
import { api, useData, useApp } from '../lib.js';
import CommandConfirm from '../components/CommandConfirm.jsx';
import { ActionButton, Card, Form, Loading, Page } from '../components/ui.jsx';

export default function Devices() {
  const list = useData('/devices', 5000);
  const commands = useData('/commands', 3000);
  const [code, setCode] = useState('');
  return (
    <Page title="Device Control Center" subtitle="Only actions you allow. Sensitive ones always ask first.">
      <Card title="Connect a device">
        <ActionButton className="btn primary" run={async () => setCode((await api('/devices/pairing-code', { method: 'POST', body: {} })).code)}>Get pairing code</ActionButton>
        {code && (
          <div>
            <p className="code">{code}</p>
            <p className="muted">Valid for 5 minutes, one use.</p>
            <p><strong>Laptop:</strong> in the <code>companion/windows</code> folder run <code>node agent.js pair {location.origin.replace(':5173', ':8787')} {code}</code> then <code>node agent.js</code></p>
            <p><strong>Phone:</strong> open <code>{location.origin}/companion</code> on the phone and enter the code.</p>
          </div>
        )}
      </Card>
      {!list.data ? <Card><Loading {...list} retry={list.reload} /></Card> : !list.data.length ? <Card><p className="muted">No devices yet.</p></Card> : (
        <div className="grid">{list.data.map((d) => <Device key={d.id} device={d} reload={() => { list.reload(); commands.reload(); }} />)}</div>
      )}
      <Card title="Recent activity">
        {!commands.data?.length ? <p className="muted">No actions yet.</p> : (
          <ul className="list">{commands.data.map((c) => (
            <li key={c.id} className="stack">
              <div className="between"><span>{c.label}: {c.args.app || c.args.url || c.args.name || c.args.folder || c.args.message}</span><small className="pill">{c.status.replace('_', ' ')}</small></div>
              {c.status === 'awaiting_confirmation' && <CommandConfirm command={c} onDone={commands.reload} />}
              {c.result?.message && <small className="muted">{c.result.message}</small>}
            </li>
          ))}</ul>
        )}
      </Card>
      {commands.data && <Files devices={list.data || []} commands={commands.data} reload={commands.reload} />}
    </Page>
  );
}

function Device({ device: d, reload }) {
  const { toast } = useApp();
  const can = (a) => d.capabilities.actions?.includes(a) && !d.disabled.includes(a);
  const send = async (action, args) => {
    await api(`/devices/${d.id}/commands`, { method: 'POST', body: { action, args } });
    reload();
    toast('Request created. Check Recent activity below to confirm or see the result.');
  };
  return (
    <Card title={d.name} action={<small className="pill"><span className={`dot ${d.online ? 'online' : 'offline'}`} /> {d.online ? 'Connected' : 'Offline'}</small>}>
      <p className="muted">{d.platform} · {Object.entries(d.info).filter(([k]) => k !== 'alarms').map(([k, v]) => `${k}: ${v}`).join(' · ') || 'waiting for details'}</p>
      {can('open_app') && <div className="chips">{d.capabilities.apps.map((a) => <ActionButton key={a.id} disabled={!d.online} run={() => send('open_app', { app: a.id })}>Open {a.name}</ActionButton>)}</div>}
      {can('open_url') && <Form className="form inline" onSubmit={(v) => send('open_url', v)}><input name="url" type="url" required placeholder="https://…" aria-label="Link" /><button className="btn" disabled={!d.online}>Open link</button></Form>}
      {can('notify') && <Form className="form inline" onSubmit={(v) => send('notify', v)}><input name="message" required maxLength={200} placeholder="Message to show" aria-label="Message" /><button className="btn" disabled={!d.online}>Send</button></Form>}
      {can('list_files') && <div className="chips">{d.capabilities.folders.map((f) => <ActionButton key={f} disabled={!d.online} run={() => send('list_files', { folder: f })}>Show files in {f}</ActionButton>)}</div>}
      <label className="toggle"><span>Share today's schedule<small>Shows reminders on this device.</small></span><input type="checkbox" checked={d.shareSchedule}
        onChange={(e) => api(`/devices/${d.id}`, { method: 'PATCH', body: { shareSchedule: e.target.checked } }).then(reload).catch((err) => toast(err.message))} /></label>
      <details>
        <summary>Permissions</summary>
        {d.capabilities.actions?.map((a) => (
          <label key={a} className="toggle"><span>{a.replaceAll('_', ' ')}</span><input type="checkbox" checked={!d.disabled.includes(a)}
            onChange={(e) => api(`/devices/${d.id}`, { method: 'PATCH', body: { disabled: e.target.checked ? d.disabled.filter((x) => x !== a) : [...d.disabled, a] } }).then(reload).catch((err) => toast(err.message))} /></label>
        ))}
      </details>
      <ActionButton className="btn danger" run={async () => { if (window.confirm(`Unpair ${d.name}?`)) { await api(`/devices/${d.id}`, { method: 'DELETE' }); reload(); } }}>Unpair</ActionButton>
    </Card>
  );
}

/** Shows the latest file listing with per-file actions. */
function Files({ devices, commands, reload }) {
  const latest = commands.find((c) => c.action === 'list_files' && c.result?.files);
  const device = latest && devices.find((d) => d.id === latest.deviceId);
  if (!device) return null;
  const send = async (action, name) => { await api(`/devices/${device.id}/commands`, { method: 'POST', body: { action, args: { folder: latest.args.folder, name } } }); reload(); };
  const can = (a) => device.capabilities.actions?.includes(a) && !device.disabled.includes(a);
  return (
    <Card title={`Files: ${latest.args.folder}`}>
      {!latest.result.files.length && <p className="muted">The folder is empty.</p>}
      <ul className="list">{latest.result.files.map((f) => (
        <li key={f}><span>{f}</span><span className="row">
          {can('open_file') && <ActionButton run={() => send('open_file', f)}>Open</ActionButton>}
          {can('trash_file') && <ActionButton run={() => send('trash_file', f)}>Trash</ActionButton>}
        </span></li>
      ))}</ul>
    </Card>
  );
}
