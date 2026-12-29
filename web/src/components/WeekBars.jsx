import { pretty } from '../lib.js';

export default function WeekBars({ days, value, unit = '' }) {
  const max = Math.max(1, ...days.map(value));
  return (
    <div className="columns">
      {days.map((d) => <div key={d.date} title={`${pretty(d.date)}: ${value(d)} ${unit}`}><b>{value(d) || ''}</b><i style={{ height: `${(value(d) / max) * 90}px` }} /><small>{pretty(d.date).slice(0, 3)}</small></div>)}
    </div>
  );
}
