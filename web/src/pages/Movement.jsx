import { useEffect, useState } from 'react';
import { api, today, pretty, useData, useApp } from '../lib.js';
import Figure from '../components/Figure.jsx';
import { ActionButton, Card, Loading, Page } from '../components/ui.jsx';

export default function Movement() {
  const { user } = useApp();
  const date = today();
  const data = useData(`/life/workout?date=${date}`);
  const [chosen, setChosen] = useState(null);
  const [step, setStep] = useState(-1);
  const [left, setLeft] = useState(0);
  const [easy, setEasy] = useState(false);
  const routine = data.data && (data.data.routines.find((r) => r.name === chosen) || data.data.routine);

  useEffect(() => {
    if (step < 0 || left <= 0) return undefined;
    const t = setTimeout(() => setLeft((n) => n - 1), 1000);
    return () => clearTimeout(t);
  }, [step, left]);

  if (!data.data) return <Page title="Gentle Movement"><Card><Loading {...data} retry={data.reload} /></Card></Page>;
  const log = async (status) => { await api('/life/workout', { method: 'POST', body: { date, status, routine: routine.name } }); setStep(-1); await data.reload(); };
  const go = (i) => { setStep(i); setLeft(routine.exercises[i]?.seconds || 0); };
  const ex = step >= 0 ? routine.exercises[step] : null;
  const last = step === routine.exercises.length - 1;
  const motion = !user.settings.reducedMotion;

  return (
    <Page title="Gentle Movement" subtitle="For feeling good and moving well. Always optional. Stop if anything hurts, or if you feel dizzy or unwell.">
      {data.data.today && <Card className="notice"><p>Today: <strong>{{ done: 'session completed. Nice work.', partly: 'you moved a little. That counts.', rest: 'resting. Rest is part of the plan.', skipped: 'skipped, and that is fine.' }[data.data.today.status]}</strong></p></Card>}
      {data.data.restDay && !data.data.today && <Card className="notice"><p>🌿 Today is a planned rest day. A short stretch is there only if you want it.</p></Card>}
      {ex ? (
        <Card title={`${step + 1} of ${routine.exercises.length}: ${ex.name}`} className="voice">
          <Figure name={ex.figure} moving={motion} />
          <p>{easy ? ex.easier : ex.how}</p>
          <p className="big-time">{left}s</p>
          <div className="row">
            <button className="btn" onClick={() => setEasy(!easy)}>{easy ? 'Show standard' : 'Make it easier'}</button>
            <button className="btn" onClick={() => setStep(-1)}>Stop</button>
            {last ? <ActionButton className="btn primary" run={() => log('done')}>Finish</ActionButton> : <button className="btn primary" onClick={() => go(step + 1)}>{left ? 'Skip to next' : 'Next'}</button>}
          </div>
          <ActionButton run={() => log('partly')}>That is enough for today</ActionButton>
        </Card>
      ) : (
        <Card title={routine.name} action={<select className="auto" value={routine.name} onChange={(e) => setChosen(e.target.value)} aria-label="Routine">{data.data.routines.map((r) => <option key={r.name}>{r.name}</option>)}</select>}>
          <p className="muted">About {Math.ceil(routine.exercises.reduce((n, x) => n + x.seconds, 0) / 60)} minutes, indoors, no equipment except a chair.</p>
          <div className="exercises">{routine.exercises.map((x) => (
            <div key={x.id}><Figure name={x.figure} moving={motion} /><strong>{x.name}</strong><small>{x.how}</small><small className="nepali">Easier: {x.easier}</small></div>
          ))}</div>
          <div className="row">
            <button className="btn primary" onClick={() => go(0)}>Start</button>
            <ActionButton run={() => log('rest')}>Rest today</ActionButton>
            <ActionButton run={() => log('skipped')}>Skip</ActionButton>
          </div>
        </Card>
      )}
      <Card title="Last 7 days">
        <div className="chips">{data.data.week.map((d) => <span key={d.date} className="pill">{pretty(d.date).slice(0, 3)} {{ done: '✓', partly: '◐', rest: '🌿', skipped: '–' }[d.status] || '·'}</span>)}</div>
        <p className="muted">{data.data.week.filter((d) => ['done', 'partly'].includes(d.status)).length} day(s) with movement.</p>
      </Card>
    </Page>
  );
}
