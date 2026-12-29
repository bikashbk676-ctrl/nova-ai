import { createContext, useCallback, useContext, useEffect, useState } from 'react';

export async function api(path, { method = 'GET', body } = {}) {
  let res;
  try {
    res = await fetch('/api' + path, { method, headers: body ? { 'content-type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
  } catch {
    throw new Error('Cannot reach the NOVA server. Check your connection.');
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    if (res.status === 401 && path !== '/me' && !path.startsWith('/auth')) window.dispatchEvent(new Event('nova:signout'));
    throw new Error(data?.error || `Request failed (${res.status}).`);
  }
  return data;
}

const pad = (n) => String(n).padStart(2, '0');
export const today = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const clock = (d = new Date()) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
export const shift = (date, n) => { const d = new Date(date + 'T12:00'); d.setDate(d.getDate() + n); return today(d); };
export const pretty = (date) => new Date(date + 'T12:00').toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });

/** Loads data from the API with loading, error and reload state. */
export function useData(path, every) {
  const [state, setState] = useState({ data: null, error: '' });
  const reload = useCallback(() => api(path)
    .then((data) => setState({ data, error: '' }))
    .catch((e) => setState((s) => ({ ...s, error: e.message }))), [path]);
  useEffect(() => {
    setState({ data: null, error: '' });
    reload();
    if (!every) return undefined;
    const id = setInterval(reload, every);
    return () => clearInterval(id);
  }, [reload, every]);
  return { ...state, reload };
}

export const App = createContext(null);
export const useApp = () => useContext(App);

const NE = {
  'My Day': 'मेरो दिन', Morning: 'बिहान', 'English Teacher': 'अंग्रेजी शिक्षक', Movement: 'व्यायाम', Gaming: 'गेम', Sleep: 'निद्रा', Alarms: 'अलार्म',
  Dashboard: 'ड्यासबोर्ड', 'AI Chat': 'AI कुराकानी', Voice: 'आवाज', 'Study Teacher': 'अध्ययन शिक्षक', Timetable: 'समय तालिका', 'Personal Growth': 'व्यक्तिगत विकास', Devices: 'उपकरणहरू', Settings: 'सेटिङ',
  'Good morning': 'शुभ प्रभात', 'Good afternoon': 'नमस्कार', 'Good evening': 'शुभ सन्ध्या',
  "Today's timetable": 'आजको तालिका', 'Daily learning': 'आजको सिकाइ', 'Study progress': 'पढाइको प्रगति', 'Personal goals': 'व्यक्तिगत लक्ष्य', 'Connected devices': 'जोडिएका उपकरण', 'Ask NOVA': 'NOVA लाई सोध्नुहोस्', 'Talk to NOVA': 'NOVA सँग बोल्नुहोस्',
};
export const useT = () => { const { user } = useApp(); return (s) => (user.settings.uiLang === 'ne' && NE[s]) || s; };
