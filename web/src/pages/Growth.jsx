import { api, today, useData, useApp } from '../lib.js';
import { ActionButton, Bar, Card, Form, Loading, Page } from '../components/ui.jsx';

export default function Growth() {
  const { toast } = useApp();
  const date = today();
  const goals = useData('/goals');
  const habits = useData(`/habits?date=${date}`);
  const plans = useData('/plans');
  const report = useData(`/report?date=${date}`);
  const act = async (list, path, method = 'POST', body = {}) => {
    try { await api(path, { method, body: method === 'DELETE' ? undefined : body }); await list.reload(); await report.reload(); }
    catch (e) { toast(e.message); }
  };
  const create = (list, path, extra = {}) => async (body) => { await api(path, { method: 'POST', body: { ...body, ...extra } }); await list.reload(); await report.reload(); };
  const del = (list, path, name) => <button className="link" onClick={() => window.confirm(`Delete "${name}"?`) && act(list, path, 'DELETE')}>Delete</button>;
  const r = report.data;

  return (
    <Page title="Personal Growth" subtitle="Goals, habits and your weekly report.">
      <div className="grid">
        <Card title="Productivity this week" className="span-2">
          {!r ? <Loading {...report} retry={report.reload} /> : (
            <>
              <p className="stat">{r.score === null ? '—' : `${r.score}%`}</p>
              <div className="columns">{r.days.map((d) => {
                const n = d.done + d.habits + d.lessons + d.quizzes;
                const max = Math.max(1, ...r.days.map((x) => x.done + x.habits + x.lessons + x.quizzes));
                return <div key={d.date} title={`${n} completed`}><b>{n}</b><i style={{ height: `${(n / max) * 80}px` }} /><small>{new Date(d.date + 'T12:00').toLocaleDateString(undefined, { weekday: 'short' })}</small></div>;
              })}</div>
              <p className="muted">{r.totals.done}/{r.totals.tasks} tasks · {r.totals.habits} habit check-ins · {r.totals.lessons} lessons · {r.totals.quizzes} quizzes</p>
              <ul>{r.tips.map((t) => <li key={t}>{t}</li>)}</ul>
            </>
          )}
        </Card>

        <Card title="Goals">
          <Form onSubmit={create(goals, '/goals', { date })} className="form inline">
            <input name="title" required maxLength={120} placeholder="New goal" aria-label="New goal" />
            <select name="period" aria-label="Goal type"><option value="daily">Today</option><option value="long">Long term</option></select>
            <button className="btn primary">Add</button>
          </Form>
          {!goals.data ? <Loading {...goals} retry={goals.reload} /> : goals.data.filter((g) => g.period === 'long' || g.date === date).map((g) => (
            <div key={g.id} className="meter">
              <div className="between"><span>{g.title} <small className="pill">{g.period === 'daily' ? 'today' : 'long term'}</small></span>{del(goals, `/goals/${g.id}`, g.title)}</div>
              <Bar value={g.progress} label={g.title} />
              <div className="row">
                <button className="btn" onClick={() => act(goals, `/goals/${g.id}`, 'PATCH', { progress: g.progress - 25 })}>−25%</button>
                <button className="btn" onClick={() => act(goals, `/goals/${g.id}`, 'PATCH', { progress: g.progress + 25 })}>+25%</button>
                <small>{g.progress}%</small>
              </div>
            </div>
          ))}
        </Card>

        <Card title="Habit tracker">
          <Form onSubmit={create(habits, '/habits')} className="form inline">
            <input name="title" required maxLength={80} placeholder="New habit" aria-label="New habit" />
            <button className="btn primary">Add</button>
          </Form>
          {!habits.data ? <Loading {...habits} retry={habits.reload} /> : habits.data.map((h) => (
            <div key={h.id} className="meter">
              <div className="between"><span>{h.title} <small className="pill">🔥 {h.streak}</small></span>{del(habits, `/habits/${h.id}`, h.title)}</div>
              <div className="week">{h.week.map((d) => (
                <button key={d.date} aria-pressed={d.done} aria-label={`${h.title} on ${d.date}`} onClick={() => act(habits, `/habits/${h.id}/toggle`, 'POST', { date: d.date })}>{new Date(d.date + 'T12:00').getDate()}</button>
              ))}</div>
            </div>
          ))}
        </Card>

        <Card title="Skill development plans" className="span-2">
          <Form onSubmit={create(plans, '/plans')} className="form inline">
            <input name="skill" required maxLength={80} placeholder="Skill to learn, e.g. public speaking" aria-label="Skill" />
            <button className="btn primary">Create plan</button>
          </Form>
          <div className="chips">{['Spoken English', 'Python programming', 'Typing speed'].map((s) => <ActionButton key={s} run={() => create(plans, '/plans')({ skill: s })}>+ {s}</ActionButton>)}</div>
          {!plans.data ? <Loading {...plans} retry={plans.reload} /> : plans.data.map((p) => (
            <div key={p.id} className="meter">
              <div className="between"><strong>{p.skill} <small className="pill">{p.source === 'ai' ? 'AI plan' : 'Template'}</small></strong>{del(plans, `/plans/${p.id}`, p.skill)}</div>
              <ul className="list">{p.steps.map((s, i) => (
                <li key={i} className={s.done ? 'done' : ''}><label><input type="checkbox" checked={s.done} onChange={() => act(plans, `/plans/${p.id}/toggle`, 'POST', { index: i })} /><span>{s.text}</span></label></li>
              ))}</ul>
            </div>
          ))}
        </Card>
      </div>
    </Page>
  );
}
