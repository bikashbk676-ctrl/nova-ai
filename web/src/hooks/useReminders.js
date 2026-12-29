import { useEffect } from 'react';
import { api, today } from '../lib.js';

export async function notify(title, body, tag) {
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
  const reg = await navigator.serviceWorker?.getRegistration();
  const options = { body, tag, icon: '/icon-192.png' };
  if (reg) reg.showNotification(title, options); else new Notification(title, options);
}

/** While the app is open, checks every 30 seconds for tasks that are due for a reminder. */
function announce(text, nepali) {
  const synth = window.speechSynthesis;
  if (!synth) return;
  const u = new SpeechSynthesisUtterance(text);
  const voice = synth.getVoices().find((v) => v.lang.startsWith(nepali ? 'ne' : 'en')) || (nepali && synth.getVoices().find((v) => v.lang.startsWith('hi')));
  if (nepali && !voice) return; // No voice that can read Devanagari: stay with the visual reminder.
  if (voice) { u.voice = voice; u.lang = voice.lang; }
  synth.speak(u);
}

export function useReminders(toast) {
  useEffect(() => {
    const check = async () => {
      let tasks;
      try { tasks = await api(`/tasks?from=${today()}&days=2`); } catch { return; }
      const now = Date.now();
      let lang = 'en';
      try { lang = (await api('/life/profile')).announce; } catch { /* English fallback */ }
      for (const t of tasks) {
        if (t.completed || (t.status && t.status !== 'pending') || !t.time || t.remind < 0) continue;
        const start = new Date(`${t.occursOn}T${t.time}`).getTime();
        const key = `nova-reminded-${t.id}-${t.occursOn}-${t.time}`;
        let seen = false;
        try { seen = Boolean(localStorage.getItem(key)); } catch { /* private mode */ }
        if (!seen && now >= start - t.remind * 60000 && now < start + 5 * 60000) {
          try { localStorage.setItem(key, '1'); } catch { /* private mode */ }
          const title = (lang === 'ne' && t.titleNe) || t.title;
          notify('NOVA reminder', `${title} · ${t.time}`, key).catch(() => {});
          toast(`⏰ ${title} · ${t.time}`);
          if (t.routineKey) announce(lang === 'ne' && t.titleNe ? `${t.titleNe} को समय भयो।` : `It is time for ${t.title}.`, lang === 'ne' && Boolean(t.titleNe));
        }
      }
    };
    check();
    const id = setInterval(check, 30000);
    return () => clearInterval(id);
  }, [toast]);
}
