import { useState } from 'react';
import { api, today, shift, pretty, useData, useApp } from '../lib.js';
import { notify } from '../hooks/useReminders.js';
import { Card, Form, Loading, Page, Tabs } from '../components/ui.jsx';

export default function Timetable() {
  const { toast } = useApp();
  const [view, setView] = useState('Day');
  const [date, setDate] = useState(today());
  const [editing, setEditing] = useState(null);
  const [permission, setPermission] = useState(typeof Notification === 'undefined' ? 'unsupported' : Notification.permission);
  const first = `${date.slice(0, 8)}01`;
  const from = view === 'Month' ? shift(first, -new Date(first + 'T12:00').getDay()) : date;
  const days = view === 'Week' ? 7 : view === 'Month' ? 42 : 1;
  const step = (n) => {
    if (view !== 'Month') return setDate(shift(date, n * days));
    const d = new Date(first + 'T12:00'); d.setMonth(d.getMonth() + n); return setDate(today(d));
  };
  const tasks = useData(`/tasks?from=${from}&days=${days}`);
  const call = async (fn) => { try { await fn(); await tasks.reload(); } catch (e) { toast(e.message); } };

  const enable = async () => {
    const p = await Notification.requestPermission();
    setPermission(p);
    if (p === 'granted') notify('NOVA AI', 'Reminders are on while the app is open.', 'welcome').catch(() => {});
  };
  const importFile = async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    await call(async () => {
      if (file.size > 500000) throw new Error('Calendar file is too large (max 500 KB).');
      const r = await api('/calendar/import', { method: 'POST', body: { ics: await file.text(), offsetMinutes: -new Date().getTimezoneOffset() } });
      toast(`Imported ${r.imported} event(s).`);
    });
  };

  return (
    <Page title="Smart Timetable" subtitle="Plan your day and week.">
      <div className="row between">
        <Tabs tabs={['Day', 'Week', 'Month']} value={view} onChange={setView} />
        <div className="row">
          <button className="btn" onClick={() => step(-1)} aria-label="Previous">‹</button>
          <input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} aria-label="Date" />
          <button className="btn" onClick={() => step(1)} aria-label="Next">›</button>
          <button className="btn" onClick={() => setDate(today())}>Today</button>
        </div>
      </div>
      <div className="grid planner">
        <Card title={editing ? 'Edit task' : 'New task'}>
          <Form key={editing?.id || 'new'} reset={!editing} onSubmit={async (body) => {
            await api(editing ? `/tasks/${editing.id}` : '/tasks', { method: editing ? 'PATCH' : 'POST', body: { ...body, remind: Number(body.remind), duration: Number(body.duration) } });
            setEditing(null); await tasks.reload();
          }}>
            <label>Title<input name="title" required maxLength={120} defaultValue={editing?.title} /></label>
            <div className="two">
              <label>{editing && editing.repeat !== 'none' ? 'Series start' : 'Date'}<input name="date" type="date" required defaultValue={editing?.date || date} /></label>
              <label>Time<input name="time" type="time" defaultValue={editing?.time} /></label>
              <label>Minutes<input name="duration" type="number" min="5" max="720" defaultValue={editing?.duration || 30} /></label>
              <label>Repeat<select name="repeat" defaultValue={editing?.repeat || 'none'}><option value="none">Once</option><option value="daily">Daily</option><option value="weekly">Weekly</option></select></label>
              <label>Type<select name="category" defaultValue={editing?.category || 'study'}>{[...new Set(['study', 'exam', 'work', 'health', 'personal', 'homework', 'english', 'meal', 'college', 'skill', 'workout', 'rest', 'project', 'gaming', 'wake', 'sleep', editing?.category].filter(Boolean))].map((c) => <option key={c}>{c}</option>)}</select></label>
              <label>Reminder<select name="remind" defaultValue={editing?.remind ?? 10}><option value="-1">Off</option><option value="0">At start</option><option value="10">10 min before</option><option value="30">30 min before</option><option value="60">1 hour before</option></select></label>
            </div>
            <button className="btn primary">{editing ? 'Save changes' : 'Add task'}</button>
            {editing && <button type="button" className="btn" onClick={() => setEditing(null)}>Cancel</button>}
          </Form>
          <hr />
          <div className="row">
            {permission === 'default' && <button className="btn" onClick={enable}>🔔 Enable notifications</button>}
            {permission === 'granted' && <small className="muted">🔔 Notifications allowed</small>}
            {permission === 'denied' && <small className="muted">Notifications are blocked in browser settings.</small>}
            {permission === 'unsupported' && <small className="muted">On iPhone, add NOVA to the Home Screen to get notifications.</small>}
            <a className="btn" href="/api/calendar/export" download>Export calendar (.ics)</a>
            <label className="btn file">Import .ics<input type="file" accept=".ics,text/calendar" onChange={importFile} /></label>
          </div>
        </Card>
        <Card title={view === 'Day' ? pretty(date) : view === 'Week' ? `Week from ${pretty(date)}` : new Date(first + 'T12:00').toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}>
          {!tasks.data ? <Loading {...tasks} retry={tasks.reload} /> : view === 'Month' ? (
            <Month from={from} month={first.slice(0, 7)} selected={date} tasks={tasks.data} open={(d) => { setDate(d); setView('Day'); }} />
          ) : (
            <>
              <p className="muted">{tasks.data.filter((t) => t.completed).length} of {tasks.data.length} completed</p>
              {Array.from({ length: days }, (_, i) => shift(date, i)).map((d) => {
                const list = tasks.data.filter((t) => t.occursOn === d);
                return (
                  <div key={d}>
                    {view === 'Week' && <h3>{pretty(d)}</h3>}
                    {!list.length && <p className="muted">Free day.</p>}
                    <ul className="list">{list.map((t) => (
                      <li key={t.id} className={t.completed ? 'done' : ''}>
                        <label><input type="checkbox" checked={t.completed} onChange={() => call(() => api(`/tasks/${t.id}/toggle`, { method: 'POST', body: { date: d } }))} />
                          <span>{t.title}<small>{t.time || 'Any time'} · {t.duration} min · {t.category}{t.repeat !== 'none' && ` · ${t.repeat}`}</small></span></label>
                        <span className="row">
                          <button className="link" onClick={() => setEditing(t)}>Edit</button>
                          <button className="link" onClick={() => window.confirm(`Delete "${t.title}"${t.repeat !== 'none' ? ' and all its repeats' : ''}?`) && call(() => api(`/tasks/${t.id}`, { method: 'DELETE' }))}>Delete</button>
                        </span>
                      </li>
                    ))}</ul>
                  </div>
                );
              })}
            </>
          )}
        </Card>
      </div>
    </Page>
  );
}

/** Dots show one-off and study items; the daily routine would fill every square. */
function Month({ from, month, selected, tasks, open }) {
  return (
    <div className="month">
      {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => <b key={i}>{d}</b>)}
      {Array.from({ length: 42 }, (_, i) => shift(from, i)).map((d) => {
        const list = tasks.filter((t) => t.occursOn === d);
        const extra = list.filter((t) => !t.routineKey).length;
        const done = list.filter((t) => t.completed).length;
        return (
          <button key={d} className={`${d.startsWith(month) ? '' : 'other'} ${d === today() ? 'today' : ''} ${d === selected ? 'selected' : ''}`} onClick={() => open(d)} aria-label={`${pretty(d)}: ${list.length} entries, ${done} done`}>
            <span>{Number(d.slice(8))}</span>
            {extra > 0 && <i>{extra}</i>}
            {done > 0 && <small>✓{done}</small>}
          </button>
        );
      })}
    </div>
  );
}
