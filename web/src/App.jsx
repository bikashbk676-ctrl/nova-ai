import { useCallback, useEffect, useState } from 'react';
import { NavLink, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { api, App as Ctx, useData, useT, useApp } from './lib.js';
import { useReminders } from './hooks/useReminders.js';
import { Icon, Orb } from './components/ui.jsx';
import Auth from './pages/Auth.jsx';
import Dashboard from './pages/Dashboard.jsx';
import ChatPage from './pages/ChatPage.jsx';
import Voice from './pages/Voice.jsx';
import Study from './pages/Study.jsx';
import Timetable from './pages/Timetable.jsx';
import Growth from './pages/Growth.jsx';
import Devices from './pages/Devices.jsx';
import Settings from './pages/Settings.jsx';
import PhoneCompanion from './pages/PhoneCompanion.jsx';
import Today from './pages/Today.jsx';
import English from './pages/English.jsx';
import Movement from './pages/Movement.jsx';
import Play from './pages/Play.jsx';
import Sleep from './pages/Sleep.jsx';
import Morning from './pages/Morning.jsx';
import Alarms from './pages/Alarms.jsx';
import Watchers from './components/Watchers.jsx';

const NAV = [
  ['/', 'Dashboard', Dashboard], ['/my-day', 'My Day', Today], ['/morning', 'Morning', Morning], ['/english', 'English Teacher', English], ['/chat', 'AI Chat', ChatPage], ['/voice', 'Voice', Voice], ['/study', 'Study Teacher', Study],
  ['/timetable', 'Timetable', Timetable], ['/movement', 'Movement', Movement], ['/play', 'Gaming', Play], ['/sleep', 'Sleep', Sleep], ['/alarms', 'Alarms', Alarms], ['/growth', 'Personal Growth', Growth], ['/devices', 'Devices', Devices], ['/settings', 'Settings', Settings],
];

export default function App() {
  const [user, setUser] = useState(undefined);
  const [toastText, setToast] = useState('');
  const toast = useCallback((m) => setToast(m), []);
  const { pathname } = useLocation();

  useEffect(() => {
    const started = Date.now();
    const done = (u) => setTimeout(() => setUser(u), Math.max(0, 900 - (Date.now() - started)));
    api('/me').then(done).catch(() => done(null));
    const out = () => setUser(null);
    window.addEventListener('nova:signout', out);
    return () => window.removeEventListener('nova:signout', out);
  }, []);
  useEffect(() => { if (!toastText) return undefined; const id = setTimeout(() => setToast(''), 6000); return () => clearTimeout(id); }, [toastText]);
  useEffect(() => {
    document.documentElement.dataset.theme = user?.settings.theme || 'midnight';
    document.documentElement.dataset.motion = user?.settings.reducedMotion ? 'off' : 'on';
    document.documentElement.lang = user?.settings.uiLang || 'en';
  }, [user]);

  // The phone companion uses its own device token, so it works without signing in.
  if (pathname === '/companion') return <PhoneCompanion />;
  if (user === undefined) return <div className="splash"><Orb size={140} state="thinking" /><h1>NOVA AI</h1><p>Your Personal AI. Your Smarter Future.</p></div>;
  if (!user) return <Auth onSignIn={setUser} />;
  return <Ctx.Provider value={{ user, setUser, toast }}><Shell />{toastText && <div className="toast" role="status">{toastText}<button onClick={() => setToast('')} aria-label="Dismiss">×</button></div>}</Ctx.Provider>;
}

function Shell() {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  const { toast, user } = useApp();
  const t = useT();
  const status = useData('/status', 60000);
  useReminders(toast);
  useEffect(() => { setOpen(false); window.scrollTo(0, 0); }, [pathname]);
  const ai = status.error ? 'offline' : status.data?.ai;
  const label = { online: 'AI online', offline: 'AI offline', not_configured: 'AI not set up', bad_key: 'AI key rejected' }[ai] || 'Checking AI…';
  return (
    <div className="shell">
      <header className="topbar">
        <button className="icon-btn" onClick={() => setOpen(true)} aria-label="Open menu"><Icon name="menu" /></button>
        <strong className="brand">NOVA AI</strong>
        <span className={`dot ${ai}`} title={label} />
      </header>
      {open && <div className="scrim" onClick={() => setOpen(false)} />}
      <aside className={`sidebar ${open ? 'open' : ''}`}>
        <div className="logo"><Orb size={38} /><div><strong className="brand">NOVA AI</strong><small>Your Personal Intelligence</small></div></div>
        <nav>{NAV.map(([to, name]) => <NavLink key={to} to={to} end><Icon name={name} /><span>{t(name)}</span></NavLink>)}</nav>
        <div className="side-foot"><span className={`dot ${ai}`} /><span>{label}</span><small>{user.name}</small></div>
      </aside>
      <main key={pathname}>
        <Routes>
          {NAV.map(([path, , El]) => <Route key={path} path={path} element={<El aiState={ai} aiLabel={label} />} />)}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      <nav className="bottom-nav">{['/', '/my-day', '/english', '/chat'].map((to) => { const [, name] = NAV.find((n) => n[0] === to); return <NavLink key={to} to={to} end><Icon name={name} /><span>{t(name)}</span></NavLink>; })}</nav>
      <Watchers />
    </div>
  );
}
