/**
 * Web companion for Android and iPhone. A web page cannot control the phone, so it only
 * reports basic status, shows messages and opens links that you tap. It works while open.
 */
import { useEffect, useState } from 'react';
import { Alert, Card, Form, Orb } from '../components/ui.jsx';

const KEY = 'nova-companion-token';
const read = () => { try { return localStorage.getItem(KEY) || ''; } catch { return ''; } };
const write = (v) => { try { v ? localStorage.setItem(KEY, v) : localStorage.removeItem(KEY); } catch { /* private mode */ } };
const call = async (route, body, token) => {
  const res = await fetch('/api/agent/' + route, { method: 'POST', headers: { 'content-type': 'application/json', ...(token && { authorization: `Bearer ${token}` }) }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || 'Request failed.'), { status: res.status });
  return data;
};

export default function PhoneCompanion() {
  const [token, setToken] = useState(read);
  const [inbox, setInbox] = useState([]);
  const [status, setStatus] = useState('Connecting…');
  const [schedule, setSchedule] = useState(null);
  const platform = /android/i.test(navigator.userAgent) ? 'android' : /iphone|ipad/i.test(navigator.userAgent) ? 'ios' : 'web';

  useEffect(() => {
    if (!token) return undefined;
    let stopped = false, timer;
    const poll = async () => {
      try {
        const battery = await navigator.getBattery?.().catch(() => null);
        const info = { network: navigator.onLine ? 'online' : 'offline', screen: `${screen.width}x${screen.height}`, ...(battery && { battery: `${Math.round(battery.level * 100)}%${battery.charging ? ' charging' : ''}` }) };
        const d = new Date();
        const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        const { commands, schedule: shared } = await call('poll', { date, info, capabilities: { actions: ['notify', 'open_url'], apps: [], folders: [] } }, token);
        for (const c of commands) {
          navigator.vibrate?.(200);
          setInbox((list) => [c, ...list]);
          if (c.action === 'notify') await call('result', { id: c.id, ok: true, message: 'Shown on the phone.' }, token);
        }
        setSchedule(shared);
        setStatus('Connected');
      } catch (e) {
        if (e.status === 401) { write(''); setToken(''); return; }
        setStatus(e.message);
      }
      if (!stopped) timer = setTimeout(poll, 4000);
    };
    poll();
    return () => { stopped = true; clearTimeout(timer); };
  }, [token]);

  const answer = async (c, ok) => {
    setInbox((list) => list.filter((x) => x.id !== c.id));
    if (ok) window.open(c.args.url, '_blank', 'noopener,noreferrer');
    await call('result', { id: c.id, ok, message: ok ? 'Opened on the phone.' : 'Declined on the phone.' }, token).catch((e) => setStatus(e.message));
  };

  return (
    <div className="auth">
      <div className="card auth-card">
        <Orb size={90} />
        <h1 className="brand">NOVA Companion</h1>
        {!token ? (
          <Form reset={false} onSubmit={async ({ code, name }) => { const r = await call('pair', { code, name, platform }); write(r.token); setToken(r.token); }}>
            <label>Device name<input name="name" required maxLength={60} defaultValue={platform === 'ios' ? 'My iPhone' : 'My phone'} /></label>
            <label>Pairing code<input name="code" required maxLength={20} autoCapitalize="characters" /></label>
            <button className="btn primary wide">Pair this phone</button>
          </Form>
        ) : (
          <>
            <p><span className={`dot ${status === 'Connected' ? 'online' : 'offline'}`} /> {status}</p>
            <p className="muted">Keep this page open to stay connected.</p>
            {schedule && <ul className="list wide-list">{schedule.filter((t) => t.time).map((t) => <li key={t.id} className={t.status === 'done' ? 'done' : ''}><span>{t.title}</span><small>{t.time}</small></li>)}</ul>}
            {inbox.map((c) => (
              <Card key={c.id}>
                {c.action === 'notify' ? <p>{c.args.message}</p> : (
                  <><p>Open this link?<br /><strong className="break">{c.args.url}</strong></p>
                    <div className="row"><button className="btn primary" onClick={() => answer(c, true)}>Open</button><button className="btn" onClick={() => answer(c, false)}>Decline</button></div></>
                )}
              </Card>
            ))}
            <button className="btn danger" onClick={async () => { await call('unpair', {}, token).catch(() => {}); write(''); setToken(''); }}>Disconnect</button>
          </>
        )}
        <Alert />
        <a className="link" href="/">Back to NOVA AI</a>
      </div>
    </div>
  );
}
