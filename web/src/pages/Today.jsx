import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, today, clock, useData, useApp } from '../lib.js';
import { ActionButton, Bar, Card, Loading, Page, Tabs, Toggle } from '../components/ui.jsx';

export const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const ICONS = { wake: '🌅', health: '🧼', english: '🗣️', meal: '🍽️', college: '🎓', study: '📘', homework: '✏️', exam: '📝', skill: '💡', workout: '🤸', rest: '🌿', project: '💻', gaming: '🎮', personal: '🏠', sleep: '🌙', work: '💼' };
const mins = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));

export default function Today() {
  const [tab, setTab] = useState('Schedule');
  return (
    <Page title="My Day" subtitle="A flexible plan. Skipping and moving things is completely fine.">
      <Tabs tabs={['Schedule', 'Daily report', 'Setup']} value={tab} onChange={setTab} />
      {tab === 'Schedule' ? <Schedule setup={() => setTab('Setup')} /> : tab === 'Daily report' ? <Report /> : <Setup done={() => setTab('Schedule')} />}
    </Page>
  );
}

function Schedule({ setup }) {
  const { toast } = useApp();
  const [now, setNow] = useState(new Date());
  const date = today(now);
  const tasks = useData(`/tasks?from=${date}&days=1`, 60000);
  const profile = useData('/life/profile');
  const meals = useData(`/life/meals?date=${date}`);
  const [plan, setPlan] = useState(null);
  useEffect(() => { const id = setInterval(() => setNow(new Date()), 30000); return () => clearInterval(id); }, []);
  const call = async (fn) => { try { await fn(); await tasks.reload(); } catch (e) { toast(e.message); } };
  const act = (t, action) => call(() => api(`/life/activity/${t.id}`, { method: 'POST', body: { date, action } }));
  const reorganize = async (apply) => {
    const r = await api('/life/reorganize', { method: 'POST', body: { date, time: clock(), apply } });
    if (apply) { setPlan(null); await tasks.reload(); toast('Your day was rearranged.'); } else setPlan(r.moves);
  };
  if (!tasks.data || !profile.data) return <Card><Loading {...(tasks.data ? profile : tasks)} retry={() => { tasks.reload(); profile.reload(); }} /></Card>;

  const minute = now.getHours() * 60 + now.getMinutes();
  const countable = tasks.data.filter((t) => !['sleep', 'wake', 'rest', 'college'].includes(t.category));
  const done = countable.filter((t) => t.completed).length;
  const isNow = (t) => t.time && t.status === 'pending' && minute >= mins(t.time) && minute < mins(t.time) + t.duration;

  return (
    <div className="grid planner">
      <div className="stack-col">
        {!profile.data.hasRoutine && <Card title="Start here"><p>Create your daily routine from your wake-up, college and bedtime.</p><button className="btn primary" onClick={setup}>Set up my routine</button></Card>}
        {!profile.data.sleep.enough && <Card className="notice"><p>🌙 {profile.data.sleep.note}</p></Card>}
        <Card title="Today so far">
          <p className="stat">{done}<small> of {countable.length} done</small></p>
          <Bar value={countable.length ? Math.round((done / countable.length) * 100) : 0} label="Completed today" />
          <div className="row"><ActionButton onError={toast} run={() => reorganize(false)}>↻ Catch up on missed study</ActionButton></div>
          {plan && (plan.length ? (
            <div className="confirm">
              <ul className="list">{plan.map((m) => <li key={m.id}><span>{m.title}</span><small>{m.action === 'move' ? `→ ${m.time} (${m.duration} min)` : m.action === 'tomorrow' ? '→ tomorrow' : 'let go today'}</small></li>)}</ul>
              <div className="row"><ActionButton className="btn primary" onError={toast} run={() => reorganize(true)}>Apply</ActionButton><button className="btn" onClick={() => setPlan(null)}>Keep as is</button></div>
            </div>
          ) : <p className="muted">Nothing to move. You are fine.</p>)}
        </Card>
        <Card title="Meals">
          {['breakfast', 'lunch', 'snacks', 'dinner'].map((m) => (
            <Toggle key={m} label={m[0].toUpperCase() + m.slice(1)} checked={Boolean(meals.data?.[m])}
              onChange={(eaten) => api('/life/meals', { method: 'POST', body: { date, meal: m, eaten } }).then(meals.reload).catch((e) => toast(e.message))} />
          ))}
        </Card>
      </div>
      <Card title={now.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })} action={<Link className="link" to="/timetable">Edit timetable</Link>}>
        {!tasks.data.length && <p className="muted">Nothing planned today.</p>}
        <ol className="timeline">
          {tasks.data.map((t) => (
            <li key={t.id} className={`${t.status} ${isNow(t) ? 'now' : ''}`}>
              <time>{t.time || '—'}</time>
              <div>
                <strong>{ICONS[t.category] || '•'} {t.title}</strong>
                <small>{t.titleNe && <span className="nepali">{t.titleNe} · </span>}{t.duration} min{t.status !== 'pending' && ` · ${t.status}`}{t.changedToday && ' · moved today'}</small>
                {!['sleep'].includes(t.category) && (
                  <span className="row">
                    <button className="link" onClick={() => call(() => api(`/tasks/${t.id}/toggle`, { method: 'POST', body: { date } }))}>{t.completed ? 'Undo' : '✓ Done'}</button>
                    {!t.completed && t.status === 'pending' && <><button className="link" onClick={() => act(t, 'skip')}>Skip</button><button className="link" onClick={() => act(t, 'postpone')}>Tomorrow</button></>}
                    {(['skipped', 'postponed'].includes(t.status) || t.changedToday) && <button className="link" onClick={() => act(t, 'reset')}>Restore</button>}
                  </span>
                )}
              </div>
            </li>
          ))}
        </ol>
      </Card>
    </div>
  );
}

function Report() {
  const [date, setDate] = useState(today());
  const r = useData(`/life/report?date=${date}`);
  const picker = <input type="date" className="auto" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} aria-label="Report date" />;
  if (!r.data) return <Card title="Daily report" action={picker}><Loading {...r} retry={r.reload} /></Card>;
  const d = r.data;
  const meals = Object.keys(d.meals);
  const list = (title, items) => (items.length ? <><h3>{title} ({items.length})</h3><ul className="list">{items.map((t, i) => <li key={i}>{t}</li>)}</ul></> : null);
  return (
    <div className="grid">
      <Card title="Summary" action={picker}>
        <ul className="list">
          <li><span>📘 Study sessions</span><strong>{d.study.done} of {d.study.planned}</strong></li>
          <li><span>🗣️ English practice</span><strong>{d.english.minutes} min · {d.english.words} words{d.english.challenge && ' · challenge ✓'}</strong></li>
          <li><span>🤸 Movement</span><strong>{{ done: 'Done', partly: 'Partly', rest: 'Rest day', skipped: 'Skipped' }[d.workout] || 'Not logged'}</strong></li>
          <li><span>🍽️ Meals logged</span><strong>{meals.length ? meals.join(', ') : 'none'}</strong></li>
          <li><span>🎮 Entertainment</span><strong>{d.gaming.minutes} of {d.gaming.allowance} min</strong></li>
        </ul>
      </Card>
      <Card title="Tasks">
        {list('Completed', d.tasks.done)}{list('Moved to tomorrow', d.tasks.postponed)}{list('Skipped', d.tasks.skipped)}{list('Not marked', d.tasks.open)}
        {!Object.values(d.tasks).flat().length && <p className="muted">No tasks on this day.</p>}
      </Card>
      <Card title="Suggested plan for the next day">
        <ul className="list">{d.tomorrow.map((t, i) => <li key={i}><span>{t.title}</span><small>{t.time}</small></li>)}</ul>
        {!d.tomorrow.length && <p className="muted">Nothing planned yet.</p>}
      </Card>
    </div>
  );
}

function Setup({ done }) {
  const { toast } = useApp();
  const loaded = useData('/life/profile');
  const [p, setP] = useState(null);
  const [warnings, setWarnings] = useState([]);
  useEffect(() => { if (loaded.data) setP(loaded.data); }, [loaded.data]);
  if (!p) return <Card><Loading {...loaded} retry={loaded.reload} /></Card>;
  const set = (patch) => setP((x) => ({ ...x, ...patch }));
  const field = (label, key, type = 'time', extra) => <label>{label}<input type={type} value={p[key]} onChange={(e) => set({ [key]: type === 'number' ? Number(e.target.value) : e.target.value })} {...extra} /></label>;
  const days = (label, key) => (
    <fieldset className="days"><legend>{label}</legend>{DAY_NAMES.map((n, i) => (
      <button key={n} type="button" aria-pressed={p[key].includes(i)} onClick={() => set({ [key]: p[key].includes(i) ? p[key].filter((d) => d !== i) : [...p[key], i] })}>{n}</button>
    ))}</fieldset>
  );
  const hours = (((Number(p.wake.slice(0, 2)) * 60 + Number(p.wake.slice(3))) - mins(p.bed) + 1440) % 1440) / 60;
  const save = async (replaceEdited) => {
    await api('/life/profile', { method: 'PUT', body: p });
    const r = await api('/life/routine', { method: 'POST', body: { date: today(), replaceEdited } });
    setWarnings(r.warnings);
    toast('Routine saved to your account.');
    if (!r.warnings.length) done();
  };
  return (
    <div className="grid">
      <Card title="Sleep and college">
        <div className="form">
          <div className="two">{field('Wake up', 'wake')}{field('Bedtime', 'bed')}{field('College starts', 'collegeStart')}{field('College ends', 'collegeEnd')}{field('Travel (minutes)', 'commute', 'number', { min: 0, max: 180 })}{field('Wind-down notice (minutes)', 'windDown', 'number', { min: 0, max: 120 })}</div>
          <p className={hours < 8 ? 'alert' : 'muted'}>🌙 {Math.round(hours * 10) / 10} hours of sleep opportunity.{hours < 8 && ' Teenagers need 8–10 hours. 8:30 PM is recommended for a 5:00 AM start.'}</p>
          {days('College days', 'collegeDays')}
          {days('Rest days (no workout planned)', 'restDays')}
        </div>
      </Card>
      <Card title="Preferences">
        <div className="form">
          <label>English level<select value={p.level} onChange={(e) => set({ level: e.target.value })}>{['beginner', 'intermediate', 'advanced'].map((l) => <option key={l}>{l}</option>)}</select></label>
          <label>Announcements and notifications<select value={p.announce} onChange={(e) => set({ announce: e.target.value })}><option value="ne">नेपाली</option><option value="en">English</option></select></label>
          <ActionButton className="btn primary" onError={toast} run={() => save(false)}>Save and update my routine</ActionButton>
          <ActionButton onError={toast} run={async () => { if (window.confirm('Replace entries you edited, and restore ones you deleted?')) await save(true); }}>Reset edited entries</ActionButton>
          {warnings.map((w) => <p key={w} className="alert">{w}</p>)}
        </div>
      </Card>
    </div>
  );
}
