import { useEffect, useRef, useState } from 'react';
import { api, today, clock, useApp } from '../lib.js';
import { useVoice } from '../hooks/useVoice.js';
import CommandConfirm from '../components/CommandConfirm.jsx';
import { Alert, Card, Orb, Page, Tabs } from '../components/ui.jsx';

export default function Voice() {
  const { user, setUser, toast } = useApp();
  const voice = useVoice();
  const [active, setActive] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [log, setLog] = useState([]);
  const [error, setError] = useState('');
  const [mic, setMic] = useState('unknown');
  const running = useRef(false);
  const convo = useRef(null);
  const logRef = useRef([]);
  const loop = useRef(null);

  useEffect(() => {
    let status;
    navigator.permissions?.query({ name: 'microphone' }).then((p) => { status = p; setMic(p.state); p.onchange = () => setMic(p.state); }).catch(() => {});
    return () => { running.current = false; if (status) status.onchange = null; };
  }, []);

  const push = (entry) => { logRef.current = [...logRef.current, entry]; setLog(logRef.current); };
  const stop = () => { running.current = false; setActive(false); voice.stopListening(); voice.stopSpeaking(); };

  // Listen -> ask NOVA -> speak the answer -> listen again, until stopped.
  loop.current = () => {
    if (!running.current) return;
    voice.listen(async (heard) => {
      if (/^(stop|बन्द गर|रोक)[.!।]?$/i.test(heard)) { stop(); return; }
      const history = logRef.current.map(({ role, content }) => ({ role, content }));
      push({ role: 'user', content: heard });
      setThinking(true); setError('');
      try {
        const res = await api('/chat', { method: 'POST', body: { message: heard, conversationId: convo.current, history, date: today(), time: clock() } });
        convo.current = res.conversationId;
        push({ role: 'assistant', content: res.reply, pending: res.pending });
        if (!running.current) return;
        // Pause the conversation when an action needs a tap to confirm.
        voice.speak(res.reply, () => (res.pending ? stop() : loop.current()));
      } catch (e) { setError(e.message); stop(); }
      finally { setThinking(false); }
    }, () => stop());
  };

  const start = async () => {
    setError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((track) => track.stop());
    } catch {
      setError(window.isSecureContext ? 'Microphone permission is needed. Allow it in your browser and try again.' : 'The microphone only works on https:// or http://localhost.');
      return;
    }
    running.current = true; setActive(true); loop.current();
  };

  const setLang = async (label) => {
    stop();
    try { setUser(await api('/me', { method: 'PATCH', body: { settings: { voiceLang: label === 'English' ? 'en-US' : 'ne-NP' } } })); }
    catch (e) { toast(e.message); }
  };
  const state = voice.listening ? 'listening' : thinking ? 'thinking' : voice.speaking ? 'speaking' : 'idle';

  return (
    <Page title="Voice Assistant" subtitle="Speak in English or Nepali. Say “stop” or press Stop to end.">
      <Card className="voice">
        <Tabs tabs={['English', 'नेपाली']} value={user.settings.voiceLang === 'ne-NP' ? 'नेपाली' : 'English'} onChange={setLang} />
        <Orb size={220} state={state} />
        <p className="heard" aria-live="polite">{voice.interim || { idle: 'Press Start to talk', listening: 'Listening…', thinking: 'Thinking…', speaking: 'Speaking…' }[state]}</p>
        {active ? <button className="btn danger big" onClick={stop}>■ Stop</button> : <button className="btn primary big" onClick={start} disabled={!voice.supported}>🎙 Start</button>}
        <small className="muted">Microphone: {mic === 'granted' ? 'allowed' : mic === 'denied' ? 'blocked' : 'you will be asked when you press Start'}. Your browser may send audio to its own speech service.</small>
        {!voice.supported && <Alert>Speech recognition is not supported in this browser. Use Chrome or Edge, or type in AI Chat.</Alert>}
        <Alert>{error || voice.error}</Alert>
      </Card>
      {log.length > 0 && (
        <Card title="Conversation">
          <div className="messages static">{log.map((m, i) => <div key={i} className={`msg ${m.role}`}><p>{m.content}</p>{m.pending && <CommandConfirm command={m.pending} />}</div>)}</div>
        </Card>
      )}
    </Page>
  );
}
