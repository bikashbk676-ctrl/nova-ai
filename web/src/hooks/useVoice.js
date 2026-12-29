import { useCallback, useEffect, useRef, useState } from 'react';
import { useApp } from '../lib.js';

const Recognition = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition);
const synth = typeof window !== 'undefined' ? window.speechSynthesis : null;
const ERRORS = {
  'not-allowed': 'Microphone permission was blocked. Allow it in your browser site settings, then try again.',
  'service-not-allowed': 'Speech recognition is not allowed in this browser.',
  'audio-capture': 'No microphone was found.',
  'no-speech': 'I did not hear anything. Try again.',
  network: 'Speech recognition needs an internet connection.',
  'language-not-supported': 'This browser cannot recognise the selected language.',
};

export function useVoices() {
  const [voices, setVoices] = useState([]);
  useEffect(() => {
    if (!synth) return undefined;
    const load = () => setVoices(synth.getVoices());
    load();
    synth.addEventListener?.('voiceschanged', load);
    return () => synth.removeEventListener?.('voiceschanged', load);
  }, []);
  return voices;
}

export function useVoice() {
  const { user } = useApp();
  const s = user.settings;
  const voices = useVoices();
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [interim, setInterim] = useState('');
  const [error, setError] = useState('');
  const rec = useRef(null);

  const stopListening = useCallback(() => { rec.current?.abort(); rec.current = null; setListening(false); setInterim(''); }, []);
  const stopSpeaking = useCallback(() => { synth?.cancel(); setSpeaking(false); }, []);

  const listen = useCallback((onFinal, onSilence) => {
    setError('');
    if (!Recognition) { setError('Speech recognition is not supported in this browser. Try Chrome or Edge.'); return; }
    stopListening();
    stopSpeaking();
    const r = new Recognition();
    r.lang = s.voiceLang;
    r.interimResults = true;
    let finalText = '', failed = false;
    r.onresult = (e) => {
      const parts = Array.from(e.results);
      finalText = parts.filter((x) => x.isFinal).map((x) => x[0].transcript).join(' ');
      setInterim(parts.map((x) => x[0].transcript).join(' '));
    };
    r.onerror = (e) => { if (e.error !== 'aborted') { failed = true; setError(ERRORS[e.error] || `Voice error: ${e.error}`); } };
    r.onend = () => {
      if (rec.current !== r) return;
      rec.current = null; setListening(false); setInterim('');
      if (finalText.trim()) onFinal(finalText.trim()); else onSilence?.(failed);
    };
    rec.current = r;
    try { r.start(); setListening(true); } catch { setError('Could not start the microphone.'); }
  }, [s.voiceLang, stopListening, stopSpeaking]);

  const speak = useCallback((text, onDone) => {
    if (!synth) { setError('Text-to-speech is not supported in this browser.'); onDone?.(); return; }
    synth.cancel();
    const nepali = /[\u0900-\u097F]/.test(text);
    const chosen = voices.find((v) => v.name === s.voiceName && v.lang.startsWith(nepali ? 'ne' : 'en'));
    // Many systems have no Nepali voice; a Hindi voice can read Devanagari as a fallback.
    const voice = chosen || voices.find((v) => v.lang.startsWith(nepali ? 'ne' : 'en')) || (nepali && voices.find((v) => v.lang.startsWith('hi')));
    if (nepali && !voice && voices.length) setError('No Nepali or Hindi voice is installed on this device, so speech may be silent.');
    const u = new SpeechSynthesisUtterance(text.slice(0, 1500));
    if (voice) u.voice = voice;
    u.lang = voice?.lang || (nepali ? 'ne-NP' : 'en-US');
    u.rate = s.rate; u.pitch = s.pitch;
    u.onstart = () => setSpeaking(true);
    u.onend = () => { setSpeaking(false); onDone?.(); };
    u.onerror = () => setSpeaking(false);
    synth.speak(u);
  }, [voices, s.voiceName, s.rate, s.pitch]);

  useEffect(() => () => { rec.current?.abort(); rec.current = null; synth?.cancel(); }, []);
  return { supported: Boolean(Recognition), listening, speaking, interim, error, listen, stopListening, speak, stopSpeaking };
}
