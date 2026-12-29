import { useEffect, useState } from 'react';
import { api, today, useData, useApp } from '../lib.js';
import WeekBars from '../components/WeekBars.jsx';
import { DAY_NAMES } from './Today.jsx';
import { ActionButton, Bar, Card, Form, Loading, Page } from '../components/ui.jsx';

export default function Play() {
  const { toast } = useApp();
  const date = today();
  const data = useData(`/life/gaming?date=${date}`, 30000);
  const profile = useData('/life/profile');
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 1000); return () => clearInterval(t); }, []);
  if (!data.data || !profile.data) return <Page title="Gaming & Entertainment"><Card><Loading {...(data.data ? profile : data)} retry={() => { data.reload(); profile.reload(); }} /></Card></Page>;
  const g = data.data;
  const run = async (action) => { await api(`/life/gaming/${action}`, { method: 'POST', body: { date } }); await data.reload(); };
  const elapsed = g.running ? Math.floor((Date.now() - g.running.started) / 1000) : 0;

  return (
    <Page title="Gaming & Entertainment" subtitle="Enjoy your time, with breaks and enough sleep.">
      <div className="grid">
        <Card title="Today" className="voice">
          <p className="big-time">{g.running ? `${Math.floor(elapsed / 60)}:${String(elapsed % 60).padStart(2, '0')}` : `${g.minutes} min`}</p>
          <Bar value={g.allowance ? Math.min(100, Math.round((g.minutes / g.allowance) * 100)) : 100} label="Play time used" />
          <p className="muted">{g.minutes >= g.allowance ? `Planned time (${g.allowance} min) is used up.` : `${g.allowance - g.minutes} of ${g.allowance} minutes left.`}</p>
          {g.running ? <ActionButton className="btn danger big" run={() => run('stop')}>■ Stop timer</ActionButton> : <ActionButton className="btn primary big" run={() => run('start')}>▶ Start playing</ActionButton>}
          <small className="muted">Break reminder every {g.breakEvery} minutes. Keep NOVA open for alerts.</small>
        </Card>
        <Card title="This week">
          <WeekBars days={g.week} value={(d) => d.minutes} unit="min" />
        </Card>
        <Card title="Weekly entertainment plan">
          <Form reset={false} onSubmit={async (v) => {
            await api('/life/profile', { method: 'PUT', body: { gaming: DAY_NAMES.map((_, i) => Number(v[`d${i}`])), gameBreakEvery: Number(v.every) } });
            if (profile.data.hasRoutine) await api('/life/routine', { method: 'POST', body: { date } });
            await Promise.all([data.reload(), profile.reload()]);
            toast('Entertainment plan saved.');
          }}>
            <div className="two">{DAY_NAMES.map((n, i) => <label key={n}>{n} (minutes)<input name={`d${i}`} type="number" min="0" max="240" defaultValue={profile.data.gaming[i]} /></label>)}
              <label>Break every (minutes)<input name="every" type="number" min="10" max="120" defaultValue={profile.data.gameBreakEvery} /></label></div>
            <button className="btn primary">Save plan</button>
          </Form>
        </Card>
      </div>
    </Page>
  );
}
