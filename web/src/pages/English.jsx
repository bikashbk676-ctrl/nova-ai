import { useEffect, useRef, useState } from 'react';
import { api, today, useData, useApp } from '../lib.js';
import { useVoice } from '../hooks/useVoice.js';
import WeekBars from '../components/WeekBars.jsx';
import { ActionButton, Alert, Bar, Card, Loading, Orb, Page } from '../components/ui.jsx';

export default function English() {
  const date = today();
  const data = useData(`/life/english?date=${date}`);
  const voice = useVoice();
  if (!data.data) return <Page title="English Teacher"><Card><Loading {...data} retry={data.reload} /></Card></Page>;
  const { words, challenge, week, scenarios, level, aiReady } = data.data;
  const todayMinutes = week.days.at(-1).minutes;
  const post = async (path) => { await api(`/life/english/${path}`, { method: 'POST', body: { date } }); await data.reload(); };

  return (
    <Page title="English Teacher" subtitle={`Speak a little every day · ${level} level`}>
      <Card title="Today's goal: 15–20 minutes" action={<small className="pill">{todayMinutes} min today</small>}>
        <Bar value={Math.min(100, Math.round((todayMinutes / 15) * 100))} label="Practice minutes" />
      </Card>
      <div className="grid planner">
        <div className="stack-col">
          <Card title="5 words for today" action={<small className="pill">{words.source === 'ai' ? 'AI picked' : 'built-in'}</small>}>
            <ul className="list">{words.words.map((w) => (
              <li key={w.word} className="stack">
                <div className="between"><strong>{w.word}</strong><button className="link" onClick={() => voice.speak(`${w.word}. ${w.example}`)}>🔊 Hear</button></div>
                <small>{w.meaning} · <span className="nepali">{w.nepali}</span></small><small>“{w.example}”</small>
              </li>
            ))}</ul>
            {words.learned ? <p className="muted">✓ Learned today</p> : <ActionButton className="btn primary" run={() => post('words')}>I practised these</ActionButton>}
          </Card>
          <Card title="Speaking challenge">
            <p>{challenge.en}</p><p className="nepali">{challenge.ne}</p>
            {challenge.done ? <p className="muted">✓ Done today</p> : <ActionButton run={() => post('challenge')}>I did it</ActionButton>}
          </Card>
          <Alert>{voice.error}</Alert>
        </div>
        <Practice scenarios={scenarios} aiReady={aiReady} onChange={data.reload} />
      </div>
      <Card title="Weekly progress">
        <p className="muted">{week.sessions} session(s) · {week.minutes} minutes · {week.words} words · {week.challenges} challenge(s)</p>
        <WeekBars days={week.days} value={(d) => d.minutes} unit="min" />
        {week.corrections.length > 0 && <><h3>Recent corrections</h3><ul className="list">{week.corrections.map((c, i) => <li key={i} className="stack"><Fix fix={c} /></li>)}</ul></>}
      </Card>
    </Page>
  );
}

const Fix = ({ fix }) => <><small><s>{fix.said}</s></small><span>✓ {fix.better}</span><small className="nepali">{fix.why}</small></>;

function Practice({ scenarios, aiReady, onChange }) {
  const { toast } = useApp();
  const voice = useVoice();
  const [scenario, setScenario] = useState('free');
  const [id, setId] = useState(null);
  const [log, setLog] = useState([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [started, setStarted] = useState(0);
  const [, tick] = useState(0);
  const session = useRef(null);
  const box = useRef(null);
  const send = useRef(null);

  useEffect(() => { if (!id) return undefined; const t = setInterval(() => tick((n) => n + 1), 1000); return () => clearInterval(t); }, [id]);
  useEffect(() => { box.current?.scrollTo({ top: box.current.scrollHeight }); }, [log, busy]);
  // Close the session if the page is left.
  useEffect(() => () => { if (session.current) api(`/life/english/session/${session.current}/end`, { method: 'POST', body: {} }).catch(() => {}); }, []);

  const start = async () => {
    const r = await api('/life/english/session', { method: 'POST', body: { date: today(), scenario } });
    session.current = r.id; setId(r.id); setStarted(Date.now()); setLog([{ role: 'assistant', content: r.opener }]);
    voice.speak(r.opener);
  };
  const end = async () => {
    voice.stopListening(); voice.stopSpeaking();
    const r = await api(`/life/english/session/${session.current}/end`, { method: 'POST', body: {} });
    session.current = null; setId(null);
    if (r.seconds) toast(`Practice saved: ${Math.max(1, Math.round(r.seconds / 60))} minute(s).`);
    await onChange();
  };
  send.current = async (message) => {
    const text = message.trim();
    if (!text || busy || !session.current) return;
    setBusy(true); setInput('');
    setLog((l) => [...l, { role: 'user', content: text }]);
    try {
      const r = await api(`/life/english/session/${session.current}/turn`, { method: 'POST', body: { message: text } });
      setLog((l) => [...l, { role: 'assistant', content: r.reply, fixes: r.fixes }]);
      voice.speak(r.reply);
    } catch (e) { toast(e.message); setInput(text); setLog((l) => l.slice(0, -1)); }
    finally { setBusy(false); }
  };
  const seconds = id ? Math.floor((Date.now() - started) / 1000) : 0;
  const state = voice.listening ? 'listening' : busy ? 'thinking' : voice.speaking ? 'speaking' : 'idle';

  return (
    <Card title="Conversation practice" action={id && <small className="pill">{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}</small>} className="voice">
      <Orb size={120} state={state} />
      {!aiReady && <Alert>Live conversation needs the AI key in server/.env. Words and challenges work without it.</Alert>}
      {!id ? (
        <>
          <div className="chips">{scenarios.map((s) => <button key={s.key} aria-pressed={scenario === s.key} onClick={() => setScenario(s.key)}>{s.label}</button>)}</div>
          <ActionButton className="btn primary big" disabled={!aiReady} run={start}>Start speaking practice</ActionButton>
        </>
      ) : (
        <>
          <div className="messages static" ref={box}>{log.map((m, i) => (
            <div key={i} className={`msg ${m.role}`}><p>{m.content}</p>{m.fixes?.map((f, j) => <div key={j} className="confirm"><Fix fix={f} /></div>)}</div>
          ))}</div>
          <p className="muted">{voice.interim || { idle: 'Tap the microphone and speak', listening: 'Listening…', thinking: 'Thinking…', speaking: 'Speaking…' }[state]}</p>
          <form className="composer" onSubmit={(e) => { e.preventDefault(); send.current(input); }}>
            <button type="button" className={`icon-btn ${voice.listening ? 'live' : ''}`} aria-label="Speak" disabled={busy}
              onClick={() => (voice.listening ? voice.stopListening() : voice.listen((heard) => send.current(heard)))}>🎙</button>
            <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="Or type your answer…" aria-label="Your answer" maxLength={1000} />
            <button className="btn primary" disabled={busy || !input.trim()}>Send</button>
          </form>
          <ActionButton run={end}>Finish session</ActionButton>
        </>
      )}
      <Alert>{voice.error}</Alert>
    </Card>
  );
}
