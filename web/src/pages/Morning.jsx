import { api, today, useData } from '../lib.js';
import { useVoice } from '../hooks/useVoice.js';
import { useEffect, useRef } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ActionButton, Alert, Card, Loading, Orb, Page, Toggle } from '../components/ui.jsx';

function script(m, ne) {
  const date = new Date().toLocaleDateString(ne ? 'ne-NP' : 'en-US', { weekday: 'long', month: 'long', day: 'numeric' });
  const w = m.weather;
  const agenda = m.agenda.slice(0, 6).map((a) => `${a.time}, ${(ne && a.titleNe) || a.title}`).join(ne ? '। ' : '. ');
  return ne
    ? [`शुभ प्रभात ${m.name}।`, `आज ${date} हो।`, w && `तापक्रम ${w.now} डिग्री, मौसम ${w.skyNe}, अधिकतम ${w.high} डिग्री।`, agenda && `आजको तालिका: ${agenda}।`, 'बिहानको खाजा खान नबिर्सनुहोस्।', `आजको रोचक तथ्य: ${m.fact.ne}`, `अंग्रेजी चुनौती: ${m.challenge.ne}`].filter(Boolean).join(' ')
    : [`Good morning, ${m.name}.`, `Today is ${date}.`, w && `It is ${w.now} degrees and ${w.sky}, with a high of ${w.high}.`, agenda && `Your plan: ${agenda}.`, 'Remember to have breakfast.', `Fact of the day: ${m.fact.en}`, `Speaking challenge: ${m.challenge.en}`].filter(Boolean).join(' ');
}

function Breakfast() {
  const date = today();
  const meals = useData(`/life/meals?date=${date}`);
  const save = async (eaten) => { await api('/life/meals', { method: 'POST', body: { date, meal: 'breakfast', eaten } }); await meals.reload(); };
  return <Card title="Breakfast"><Toggle label="I have had breakfast" checked={Boolean(meals.data?.breakfast)} onChange={(v) => save(v).catch(() => meals.reload())} /><small className="muted">A good breakfast helps you concentrate at college.</small></Card>;
}

export default function Morning() {
  const data = useData(`/life/morning?date=${today()}`);
  const voice = useVoice();
  // Arriving from the wake-up alarm reads the briefing once, without another tap.
  const fromAlarm = useLocation().state?.speak;
  const spoken = useRef(false);
  useEffect(() => {
    if (!fromAlarm || spoken.current || !data.data) return undefined;
    const t = setTimeout(() => { spoken.current = true; voice.speak(script(data.data, data.data.announce === 'ne')); }, 600);
    return () => clearTimeout(t);
  }, [fromAlarm, data.data, voice.speak]);
  if (!data.data) return <Page title="Good morning"><Card><Loading {...data} retry={data.reload} /></Card></Page>;
  const m = data.data;
  const ne = m.announce === 'ne';
  const locate = () => new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error('Location is not available in this browser.'));
    navigator.geolocation.getCurrentPosition(async ({ coords }) => {
      try { await api('/life/profile', { method: 'PUT', body: { location: { lat: coords.latitude, lon: coords.longitude } } }); await data.reload(); resolve(); } catch (e) { reject(e); }
    }, () => reject(new Error('Location permission was not given.')), { timeout: 10000 });
  });

  return (
    <Page title={ne ? `शुभ प्रभात, ${m.name}` : `Good morning, ${m.name}`} subtitle={new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}>
      <Card className="voice">
        <Orb size={150} state={voice.speaking ? 'speaking' : 'idle'} />
        <button className="btn primary big" onClick={() => (voice.speaking ? voice.stopSpeaking() : voice.speak(script(m, ne)))}>{voice.speaking ? '■ Stop' : ne ? '🔊 बिहानको विवरण सुन्नुहोस्' : '🔊 Play my briefing'}</button>
        <Alert>{voice.error}</Alert>
      </Card>
      <div className="grid">
        <Card title="Weather">
          {m.weather ? <><p className="stat">{m.weather.now}°C</p><p className="muted">{m.weather.sky} · high {m.weather.high}° · rain {m.weather.rain}%</p><small className="muted">Data: Open-Meteo.com</small></>
            : <p className="muted">{m.hasLocation ? 'Weather is unavailable right now.' : 'Share your approximate location (about 10 km) to see weather. It is sent to Open-Meteo.'}</p>}
          <div className="row">
            <ActionButton run={locate}>{m.hasLocation ? 'Update location' : 'Use my location'}</ActionButton>
            {m.hasLocation && <ActionButton run={async () => { await api('/life/profile', { method: 'PUT', body: { location: null } }); await data.reload(); }}>Forget location</ActionButton>}
          </div>
        </Card>
        <Breakfast />
        <Card title="Fact of the day"><p>{m.fact.en}</p><p className="nepali">{m.fact.ne}</p></Card>
        <Card title="Speaking challenge" action={<Link className="link" to="/english">Practise</Link>}><p>{m.challenge.en}</p><p className="nepali">{m.challenge.ne}</p></Card>
        <Card title="Today's timetable" action={<Link className="link" to="/my-day">Open</Link>}>
          <ul className="list">{m.agenda.map((a, i) => <li key={i}><span>{a.title}</span><small>{a.time}</small></li>)}</ul>
          {!m.agenda.length && <p className="muted">No plan yet.</p>}
        </Card>
      </div>
    </Page>
  );
}
