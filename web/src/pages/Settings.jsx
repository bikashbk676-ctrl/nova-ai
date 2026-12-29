import { Link } from 'react-router-dom';
import { api, useData, useApp } from '../lib.js';
import { useVoice, useVoices } from '../hooks/useVoice.js';
import { ActionButton, Alert, Card, Form, Loading, Page, Toggle } from '../components/ui.jsx';

export default function Settings({ aiLabel }) {
  const { user, setUser, toast } = useApp();
  const s = user.settings;
  const voices = useVoices();
  const voice = useVoice();
  const memories = useData('/memories');
  const status = useData('/status');
  const save = async (settings) => { try { setUser(await api('/me', { method: 'PATCH', body: { settings } })); } catch (e) { toast(e.message); } };
  const select = (label, key, options) => (
    <label>{label}<select value={s[key]} onChange={(e) => save({ [key]: e.target.value })}>{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
  );

  return (
    <Page title="Settings" subtitle="Changes are saved to your account.">
      <div className="grid">
        <Card title="Language">
          <div className="form">
            {select('Menu and dashboard language', 'uiLang', [['en', 'English'], ['ne', 'नेपाली']])}
            {select('AI reply language', 'replyLang', [['auto', 'Same as my message'], ['en', 'English'], ['ne', 'नेपाली']])}
            {select('Speech recognition language', 'voiceLang', [['en-US', 'English'], ['ne-NP', 'नेपाली']])}
          </div>
        </Card>
        <Card title="Voice">
          <div className="form">
            {select('Preferred voice', 'voiceName', [['', 'Automatic'], ...voices.filter((v) => /^(en|ne)/.test(v.lang)).map((v) => [v.name, `${v.name} (${v.lang})`])])}
            <label>Speed: {s.rate}<input type="range" min="0.6" max="1.6" step="0.1" value={s.rate} onChange={(e) => save({ rate: Number(e.target.value) })} /></label>
            <label>Pitch: {s.pitch}<input type="range" min="0.6" max="1.4" step="0.1" value={s.pitch} onChange={(e) => save({ pitch: Number(e.target.value) })} /></label>
            <Toggle label="Read chat replies aloud" checked={s.autoSpeak} onChange={(v) => save({ autoSpeak: v })} />
            <button className="btn" onClick={() => voice.speak('Namaste! I am NOVA, your personal intelligence.')}>Test voice</button>
            <Alert>{voice.error}</Alert>
          </div>
        </Card>
        <Card title="Theme">
          <div className="form">
            {select('Colour theme', 'theme', [['midnight', 'Midnight (navy and blue)'], ['nebula', 'Nebula (purple)'], ['oled', 'Pure black']])}
            <Toggle label="Reduce motion" checked={s.reducedMotion} onChange={(v) => save({ reducedMotion: v })} />
          </div>
        </Card>
        <Card title="AI configuration">
          <div className="form">
            <p className="muted">{aiLabel}{status.data?.model && ` · ${status.data.provider} · ${status.data.model}`}. The API key is set in <code>server/.env</code> and is never sent to this app.</p>
            {select('Reply length', 'replyLength', [['short', 'Short'], ['medium', 'Medium'], ['long', 'Detailed']])}
            <Toggle label="Explain things simply" checked={s.simple} onChange={(v) => save({ simple: v })} />
          </div>
        </Card>
        <Card title="Privacy">
          <Toggle label="Save conversation history" checked={s.saveHistory} onChange={(v) => save({ saveHistory: v })} />
          <Toggle label="Use remembered preferences" hint="Messages, preferences and today's tasks are sent to your AI provider to answer you." checked={s.memory} onChange={(v) => save({ memory: v })} />
          <h3>Remembered preferences</h3>
          {!memories.data ? <Loading {...memories} retry={memories.reload} /> : (
            <ul className="list">{memories.data.map((m) => <li key={m.id}><span>{m.text}</span><ActionButton run={async () => { await api(`/memories/${m.id}`, { method: 'DELETE' }); await memories.reload(); }}>Forget</ActionButton></li>)}</ul>
          )}
          {s.memory && <Form className="form inline" onSubmit={async (body) => { await api('/memories', { method: 'POST', body }); await memories.reload(); }}><input name="text" required maxLength={300} placeholder="e.g. I prefer short examples" aria-label="Preference" /><button className="btn">Add</button></Form>}
          <div className="row">
            <a className="btn" href="/api/me/export" download>Download my data</a>
            <ActionButton className="btn danger" run={async () => { if (window.confirm('Delete all chat history?')) { await api('/conversations', { method: 'DELETE' }); toast('Chat history deleted.'); } }}>Delete chat history</ActionButton>
          </div>
        </Card>
        <Card title="Device permissions">
          <p className="muted">Each device has its own switches. Microphone and notification access are controlled by your browser.</p>
          <Link className="btn" to="/devices">Manage devices</Link>
        </Card>
        <Card title="Account">
          <p className="muted">{user.email}</p>
          <Form reset={false} onSubmit={async (body) => { setUser(await api('/me', { method: 'PATCH', body })); toast('Name saved.'); }}>
            <label>Name<input name="name" defaultValue={user.name} required maxLength={60} /></label><button className="btn">Save name</button>
          </Form>
          <Form onSubmit={async (body) => { await api('/me/password', { method: 'POST', body }); toast('Password changed. Other sessions were signed out.'); }}>
            <label>Current password<input name="current" type="password" required autoComplete="current-password" /></label>
            <label>New password<input name="next" type="password" required minLength={8} autoComplete="new-password" /></label>
            <button className="btn">Change password</button>
          </Form>
          <ActionButton run={async () => { await api('/auth/logout', { method: 'POST', body: {} }); setUser(null); }}>Sign out</ActionButton>
        </Card>
        <Card title="Delete account">
          <Form onSubmit={async (body) => { if (!window.confirm('Permanently delete your account and all data?')) return; await api('/me', { method: 'DELETE', body }); setUser(null); }}>
            <label>Password<input name="password" type="password" required /></label><button className="btn danger">Delete my account</button>
          </Form>
        </Card>
      </div>
    </Page>
  );
}
