/** Runs while NOVA is open: rings alarms and watches the gaming timer. */
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, today, clock, useApp } from '../lib.js';
import { notify } from '../hooks/useReminders.js';
import { audioReady, playSound, stopSound, unlockAudio } from '../lib/sound.js';
import { Orb } from './ui.jsx';

const get = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const set = (k, v) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } };

export default function Watchers() {
  const { toast } = useApp();
  const go = useNavigate();
  const [ringing, setRinging] = useState(null);
  const [silent, setSilent] = useState(false);
  const snoozed = useRef(null);
  const current = useRef(null);
  current.current = ringing;

  const ring = useCallback(async (alarm) => {
    setRinging(alarm);
    notify(`⏰ ${alarm.label}`, alarm.time, `alarm-${alarm.id}`).catch(() => {});
    navigator.vibrate?.([400, 200, 400, 200, 400]);
    setSilent(!(await playSound(alarm.sound)));
  }, []);

  useEffect(() => {
    const unlock = () => unlockAudio();
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    return () => { window.removeEventListener('pointerdown', unlock); window.removeEventListener('keydown', unlock); stopSound(); };
  }, []);

  useEffect(() => {
    let alarms = [];
    const check = async () => {
      try { alarms = await api('/life/alarms'); } catch { /* keep the last list so alarms still ring offline */ }
      if (current.current) return;
      if (snoozed.current && Date.now() >= snoozed.current.at) { const a = snoozed.current.alarm; snoozed.current = null; ring(a); return; }
      const now = new Date();
      for (const a of alarms) {
        const late = (now - new Date(`${today(now)}T${a.time}`)) / 60000;
        const key = `nova-rang-${a.id}-${today(now)}-${a.time}`;
        if (a.enabled && a.days.includes(now.getDay()) && late >= 0 && late < 10 && !get(key)) { set(key, '1'); ring(a); return; }
      }
    };
    check();
    const id = setInterval(check, 10000);
    return () => clearInterval(id);
  }, [ring]);

  useEffect(() => {
    const check = async () => {
      let g;
      try { g = await api(`/life/gaming?date=${today()}`); } catch { return; }
      if (!g.running) return;
      const session = Math.floor((Date.now() - g.running.started) / 60000);
      const say = (key, title, body) => { if (!get(key)) { set(key, '1'); notify(title, body, key).catch(() => {}); toast(`${title}: ${body}`); playSound('bells').then(() => setTimeout(stopSound, 2000)); } };
      if (g.minutes >= g.allowance) say(`nova-game-over-${g.running.id}`, 'Play time finished', `You planned ${g.allowance} minutes today. A good moment to wrap up.`);
      else {
        const breaks = Math.floor(session / g.breakEvery);
        if (breaks >= 1) say(`nova-break-${g.running.id}-${breaks}`, 'Break time', 'Stand up, look far away and drink some water.');
      }
    };
    const id = setInterval(check, 30000);
    check();
    return () => clearInterval(id);
  }, [toast]);

  if (!ringing) return null;
  const close = () => { stopSound(); setRinging(null); };
  return (
    <div className="ringing" role="alertdialog" aria-label={ringing.label}>
      <Orb size={180} state="speaking" />
      <p className="big-time">{clock()}</p>
      <h1>{ringing.label}</h1>
      {(silent && !audioReady()) && <button className="btn" onClick={() => playSound(ringing.sound).then((ok) => setSilent(!ok))}>🔊 Tap for sound</button>}
      <div className="row">
        <button className="btn big" onClick={() => { snoozed.current = { at: Date.now() + 9 * 60000, alarm: ringing }; close(); }}>Snooze 9 min</button>
        <button className="btn primary big" onClick={() => { const wake = ringing.kind === 'wake'; close(); if (wake) go('/morning', { state: { speak: true } }); }}>Stop</button>
      </div>
    </div>
  );
}
