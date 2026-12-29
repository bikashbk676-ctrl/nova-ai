import { api, today, clock, pretty, useData, useApp } from '../lib.js';
import WeekBars from '../components/WeekBars.jsx';
import { ActionButton, Card, Form, Loading, Page } from '../components/ui.jsx';
import { Link } from 'react-router-dom';

export default function Sleep() {
  const { toast } = useApp();
  const date = today();
  const data = useData(`/life/sleep?date=${date}`);
  if (!data.data) return <Page title="Sleep"><Card><Loading {...data} retry={data.reload} /></Card></Page>;
  const { plan, week, average, bedSpread } = data.data;
  const log = async (body) => { await api('/life/sleep', { method: 'POST', body }); await data.reload(); };
  // A night belongs to the day you wake up, so an evening bedtime is filed under tomorrow.
  const bedNow = async () => {
    const now = new Date();
    const night = new Date(now);
    if (now.getHours() >= 12) night.setDate(night.getDate() + 1);
    await log({ date: today(night), bed: clock(now) });
    toast('Good night. शुभ रात्री।');
  };

  return (
    <Page title="Sleep" subtitle="A steady bedtime matters as much as the alarm.">
      <div className="grid">
        <Card title="Your plan">
          <p className="stat">{plan.bed}<small> → {plan.wake}</small></p>
          <p className={plan.enough ? 'muted' : 'alert'}>{plan.note}</p>
          <p className="muted">Wind-down notice {plan.windDown} minutes before bed: dim the lights, put the phone away, prepare tomorrow.</p>
          <div className="row"><Link className="btn" to="/my-day">Change times</Link><Link className="btn" to="/alarms">Alarms</Link></div>
        </Card>
        <Card title="Tonight and this morning">
          <div className="row">
            <ActionButton className="btn primary" run={bedNow}>🌙 I'm going to bed</ActionButton>
            <ActionButton run={() => log({ date, wake: clock() })}>🌅 I just woke up</ActionButton>
          </div>
          <h3>Or enter a night</h3>
          <Form onSubmit={log}>
            <div className="two"><label>Woke up on<input name="date" type="date" required defaultValue={date} /></label><span /><label>Went to bed<input name="bed" type="time" /></label><label>Woke at<input name="wake" type="time" /></label></div>
            <button className="btn">Save</button>
          </Form>
        </Card>
        <Card title="Last 7 nights">
          <WeekBars days={week} value={(d) => d.hours || 0} unit="h" />
          <p className="muted">{average === null ? 'No complete nights logged yet.' : `Average ${average} hours.`}{bedSpread !== null && (bedSpread <= 45 ? ' Your bedtime is steady.' : ` Bedtime varied by ${bedSpread} minutes; a steadier time may help.`)}</p>
          <ul className="list">{week.filter((n) => n.bed || n.wake).map((n) => <li key={n.date}><span>{pretty(n.date)}</span><small>{n.bed || '?'} → {n.wake || '?'}</small></li>)}</ul>
        </Card>
      </div>
    </Page>
  );
}
