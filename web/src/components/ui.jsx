import { useState } from 'react';

const PATHS = {
  Dashboard: 'M3 3h8v8H3zM13 3h8v5h-8zM13 10h8v11h-8zM3 13h8v8H3z',
  'AI Chat': 'M4 4h16v12H9l-5 4z',
  Voice: 'M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM5 11a7 7 0 0 0 14 0M12 18v3',
  'Study Teacher': 'M2 8l10-5 10 5-10 5zM6 10.5V16c3 3 9 3 12 0v-5.5',
  Timetable: 'M4 5h16v16H4zM4 10h16M8 3v4M16 3v4',
  'Personal Growth': 'M3 17l6-6 4 4 8-9M15 6h6v6',
  Devices: 'M3 5h13v10H3zM1 19h15M18 9h4v11h-4z',
  Settings: 'M4 7h10M18 7h2M4 17h2M10 17h10M14 4v6M6 14v6',
  'My Day': 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2',
  Morning: 'M4 18h16M7 14a5 5 0 0 1 10 0M12 3v3M4 9l2 2M20 9l-2 2',
  'English Teacher': 'M4 5h16v11H11l-5 4v-4H4zM8 12l2.500-5 2.500 5M9 10.500h3',
  Movement: 'M12 3.500a1.500 1.500 0 1 0 0 3 1.500 1.500 0 0 0 0-3zM5 8l7 2 7-2M12 10v5M12 15l-4 6M12 15l4 6',
  Gaming: 'M7 8h10a5 5 0 0 1 4 8c-1 2-3 1-5-2H8c-2 3-4 4-5 2a5 5 0 0 1 4-8zM8 10v3M6.500 11.500h3',
  Sleep: 'M20 14A8 8 0 0 1 10 4a8 8 0 1 0 10 10z',
  Alarms: 'M12 6a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM12 10v3l2 2M5 3L2 6M19 3l3 3',
  menu: 'M4 6h16M4 12h16M4 18h16',
  send: 'M4 12l16-8-6 16-3-6z',
  stop: 'M6 6h12v12H6z',
};
export const Icon = ({ name, size = 20 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={PATHS[name]} /></svg>
);

export const Orb = ({ size = 180, state = 'idle' }) => (
  <div className={`orb ${state}`} style={{ '--size': `${size}px` }} role="img" aria-label={`NOVA is ${state}`}>
    <i className="ring" /><i className="ring two" /><i className="core" />
  </div>
);

export const Card = ({ title, action, children, className = '' }) => (
  <section className={`card ${className}`}>
    {(title || action) && <header><h2>{title}</h2>{action}</header>}
    {children}
  </section>
);
export const Page = ({ title, subtitle, children }) => (
  <div className="page"><div className="page-head"><h1>{title}</h1>{subtitle && <p className="muted">{subtitle}</p>}</div>{children}</div>
);
export const Alert = ({ children }) => (children ? <p className="alert" role="alert">{children}</p> : null);
export const Bar = ({ value, label }) => (
  <div className="bar" role="progressbar" aria-label={label} aria-valuenow={value} aria-valuemin="0" aria-valuemax="100"><i style={{ width: `${value}%` }} /></div>
);
export const Loading = ({ error, retry }) => (error
  ? <div><Alert>{error}</Alert><button className="btn" onClick={retry}>Retry</button></div>
  : <div className="skeleton" aria-label="Loading" />);

export function Tabs({ tabs, value, onChange }) {
  return <div className="tabs" role="tablist">{tabs.map((t) => <button key={t} role="tab" aria-selected={value === t} onClick={() => onChange(t)}>{t}</button>)}</div>;
}
export const Toggle = ({ label, checked, onChange, hint }) => (
  <label className="toggle"><span>{label}{hint && <small>{hint}</small>}</span><input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} /></label>
);

/** A button that runs an async action, blocks double clicks and reports errors. */
export function ActionButton({ run, onError, children, className = 'btn', ...props }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const click = async () => {
    setBusy(true); setError('');
    try { await run(); } catch (e) { onError ? onError(e.message) : setError(e.message); } finally { setBusy(false); }
  };
  return <><button {...props} type="button" className={className} disabled={busy || props.disabled} onClick={click}>{busy ? 'Working…' : children}</button>{error && <span className="error-inline" role="alert">{error}</span>}</>;
}

/** A form that collects named fields, calls onSubmit, then resets. */
export function Form({ onSubmit, children, reset = true, className = 'form' }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    setBusy(true); setError('');
    try { await onSubmit(Object.fromEntries(new FormData(form))); if (reset) form.reset(); }
    catch (err) { setError(err.message); }
    finally { setBusy(false); }
  };
  return <form className={className} onSubmit={submit}><fieldset disabled={busy}>{children}</fieldset><Alert>{error}</Alert></form>;
}
