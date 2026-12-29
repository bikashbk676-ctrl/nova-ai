import { Link, useNavigate } from 'react-router-dom';
import { api, today, useApp, useData, useT } from '../lib.js';
import Chat from '../components/Chat.jsx';
import { Bar, Card, Loading, Orb } from '../components/ui.jsx';

/** The next six activities, so the card stays useful in the afternoon. */
function upcoming(list) {
  const now = new Date(), minute = now.getHours() * 60 + now.getMinutes();
  const ahead = list.filter((t) => !t.time || Number(t.time.slice(0, 2)) * 60 + Number(t.time.slice(3)) + t.duration > minute);
  return (ahead.length ? ahead : list.slice(-6)).slice(0, 6);
}

export default function Dashboard({ aiState, aiLabel }) {
  const { user, toast } = useApp();
  const t = useT();
  const go = useNavigate();
  const date = today();
  const tasks = useData(`/tasks?from=${date}&days=1`);
  const progress = useData(`/study/progress?date=${date}`);
  const goals = useData('/goals');
  const devices = useData('/devices', 8000);
  const hour = new Date().getHours();
  const greeting = t(hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening');
  const toggle = (task) => api(`/tasks/${task.id}/toggle`, { method: 'POST', body: { date } }).then(tasks.reload).catch((e) => toast(e.message));
  const more = (to, text) => <Link className="link" to={to}>{text}</Link>;

  return (
    <div className="page">
      <section className="hero card">
        <div>
          <p className={`status ${aiState}`}><span className={`dot ${aiState}`} />{aiLabel}</p>
          <h1>{greeting}, <span className="gradient">{user.name.split(' ')[0]}</span></h1>
          <p className="muted">{new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}
            {tasks.data && ` · ${tasks.data.filter((x) => x.status === 'pending' && !['sleep', 'wake', 'rest', 'college'].includes(x.category)).length} task(s) left today`}</p>
          <div className="row">
            <button className="btn primary" onClick={() => go('/voice')}>🎙 {t('Talk to NOVA')}</button>
            <button className="btn" onClick={() => go('/timetable')}>Plan my day</button>
          </div>
        </div>
        <button className="orb-button" onClick={() => go('/voice')} aria-label="Open voice assistant"><Orb size={190} /></button>
      </section>

      <div className="grid dash">
        <Card title={t('Ask NOVA')} action={more('/chat', 'Full chat')} className="span-2 tall"><Chat compact /></Card>

        <Card title={t("Today's timetable")} action={more('/timetable', 'Edit')}>
          {!tasks.data ? <Loading {...tasks} retry={tasks.reload} /> : !tasks.data.length ? <p className="muted">Nothing planned yet. <Link to="/timetable">Add a task</Link>.</p> : (
            <ul className="list">{upcoming(tasks.data).map((x) => (
              <li key={x.id} className={x.completed ? 'done' : ''}><label><input type="checkbox" checked={x.completed} onChange={() => toggle(x)} /><span>{x.title}</span></label><small>{x.time || 'Any time'}</small></li>
            ))}</ul>
          )}
        </Card>

        <Card title={t('Daily learning')} action={more('/study', 'Study')}>
          {!progress.data ? <Loading {...progress} retry={progress.reload} /> : (
            <ul className="list">{progress.data.recommendations.map((r) => <li key={r.subject}><Link to={`/study?subject=${r.subject}`}>{r.text}</Link></li>)}</ul>
          )}
        </Card>

        <Card title={t('Study progress')} action={progress.data && <small className="pill">🔥 {progress.data.streak} day streak</small>}>
          {!progress.data ? <Loading {...progress} retry={progress.reload} /> : progress.data.subjects.map((s) => (
            <div key={s.key} className="meter"><div className="between"><span>{s.label}</span><small>{s.accuracy === null ? 'No quizzes yet' : `${s.accuracy}% accuracy`}</small></div><Bar value={s.accuracy || 0} label={s.label} /></div>
          ))}
        </Card>

        <Card title={t('Personal goals')} action={more('/growth', 'Manage')}>
          {!goals.data ? <Loading {...goals} retry={goals.reload} /> : !goals.data.length ? <p className="muted">Set your first goal in <Link to="/growth">Personal Growth</Link>.</p> :
            goals.data.filter((g) => g.progress < 100 || g.date === date).slice(-4).map((g) => (
              <div key={g.id} className="meter"><div className="between"><span>{g.title}</span><small>{g.progress}%</small></div><Bar value={g.progress} label={g.title} /></div>
            ))}
        </Card>

        <Card title={t('Connected devices')} action={more('/devices', 'Control center')}>
          {!devices.data ? <Loading {...devices} retry={devices.reload} /> : !devices.data.length ? <p className="muted">No devices paired. <Link to="/devices">Connect one</Link>.</p> : (
            <ul className="list">{devices.data.map((d) => <li key={d.id}><span><span className={`dot ${d.online ? 'online' : 'offline'}`} /> {d.name}</span><small>{d.online ? 'Connected' : 'Offline'}</small></li>)}</ul>
          )}
        </Card>
      </div>
    </div>
  );
}
