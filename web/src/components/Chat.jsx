import { useEffect, useRef, useState } from 'react';
import { api, today, clock, useApp, useT } from '../lib.js';
import { useVoice } from '../hooks/useVoice.js';
import CommandConfirm from './CommandConfirm.jsx';
import { Alert, Icon, ActionButton } from './ui.jsx';

export default function Chat({ conversationId = null, onConversation, mode = 'general', initial = '', compact }) {
  const { user } = useApp();
  const t = useT();
  const voice = useVoice();
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const id = useRef(conversationId);
  const box = useRef(null);

  useEffect(() => {
    if (conversationId === id.current && messages.length) return;
    id.current = conversationId;
    setError('');
    if (!conversationId) { setMessages([]); return; }
    api(`/conversations/${conversationId}`).then(setMessages).catch((e) => setError(e.message));
  }, [conversationId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { box.current?.scrollTo({ top: box.current.scrollHeight, behavior: 'smooth' }); }, [messages, busy]);

  const send = async (value) => {
    const message = value.trim();
    if (!message || busy) return;
    const history = messages.map(({ role, content }) => ({ role, content }));
    setMessages((m) => [...m, { role: 'user', content: message }]);
    setInput(''); setBusy(true); setError('');
    try {
      const res = await api('/chat', { method: 'POST', body: { message, mode, conversationId: id.current, history: user.settings.saveHistory ? undefined : history, date: today(), time: clock() } });
      id.current = res.conversationId;
      setMessages((m) => [...m, { role: 'assistant', content: res.reply, pending: res.pending, suggestion: res.suggestion }]);
      if (res.conversationId) onConversation?.(res.conversationId);
      if (user.settings.autoSpeak) voice.speak(res.reply);
    } catch (e) {
      setError(e.message); setInput(message);
      setMessages((m) => m.slice(0, -1));
    } finally { setBusy(false); }
  };

  return (
    <div className={`chat ${compact ? 'compact' : ''}`}>
      <div className="messages" ref={box} aria-live="polite">
        {!messages.length && (
          <div className="empty">
            <p>{t('Ask NOVA')} — English or नेपाली</p>
            <div className="chips">{['Explain photosynthesis simply', 'मेरो आजको पढाइ योजना बनाइदेऊ', 'Give me a productivity tip'].map((q) => <button key={q} onClick={() => send(q)}>{q}</button>)}</div>
          </div>
        )}
        {messages.map((m, i) => (
          <div key={i} className={`msg ${m.role}`}>
            <p>{m.content}</p>
            {m.pending && <CommandConfirm command={m.pending} />}
            {m.suggestion && <Memory text={m.suggestion} />}
            {m.role === 'assistant' && <button className="link" onClick={() => (voice.speaking ? voice.stopSpeaking() : voice.speak(m.content))}>{voice.speaking ? 'Stop audio' : '🔊 Listen'}</button>}
          </div>
        ))}
        {busy && <div className="msg assistant typing" aria-label="NOVA is thinking"><i /><i /><i /></div>}
      </div>
      <Alert>{error || voice.error}</Alert>
      <form className="composer" onSubmit={(e) => { e.preventDefault(); send(input); }}>
        <button type="button" className={`icon-btn ${voice.listening ? 'live' : ''}`} aria-label={voice.listening ? 'Stop listening' : 'Start voice input'}
          onClick={() => (voice.listening ? voice.stopListening() : voice.listen(send))}><Icon name={voice.listening ? 'stop' : 'Voice'} /></button>
        <input value={voice.listening ? voice.interim : input} onChange={(e) => setInput(e.target.value)} readOnly={voice.listening}
          placeholder={voice.listening ? 'Listening…' : t('Ask NOVA') + '…'} aria-label="Message" maxLength={6000} />
        <button className="icon-btn primary" aria-label="Send" disabled={busy || !input.trim()}><Icon name="send" /></button>
      </form>
    </div>
  );
}

function Memory({ text }) {
  const [state, setState] = useState('ask');
  if (state !== 'ask') return <small className="muted">{state === 'saved' ? 'Saved to your preferences.' : 'Not saved.'}</small>;
  return (
    <div className="confirm">
      <span>Remember “{text}”?</span>
      <div className="row">
        <ActionButton className="btn primary" run={async () => { await api('/memories', { method: 'POST', body: { text } }); setState('saved'); }}>Save</ActionButton>
        <button className="btn" onClick={() => setState('no')}>No</button>
      </div>
    </div>
  );
}
