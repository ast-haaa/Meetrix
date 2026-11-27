'use client';
import { useState } from 'react';
import s from './dashboard.module.css';

export function ActivityChart({ title, series }: { title: string; series: { label: string; dates: string[] }[] }) {
  const [range, setRange] = useState(7);
  const [selected, setSelected] = useState<number>();
  const span = range === 7 ? 1 : 5;
  const buckets = Array.from({ length: range / span }, (_, index) => {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    start.setDate(start.getDate() - range + 1 + index * span);
    const end = new Date(start);
    end.setDate(end.getDate() + span);
    return { label: start.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
      counts: series.map(({ dates }) => dates.filter(date => +new Date(date) >= +start && +new Date(date) < +end).length) };
  });
  const current = selected ?? buckets.length - 1;
  const max = Math.max(1, ...buckets.flatMap(b => b.counts));
  return <section className={s.panel}>
    <div className={s.panelHead}>
      <div><h2>{title}</h2><p className={s.muted}>Records by creation date</p></div>
      <div className={s.segment} aria-label="Activity date range">
        {[7, 30].map(days => <button key={days} aria-pressed={range === days} onClick={() => { setRange(days); setSelected(undefined); }}>{days} days</button>)}
      </div>
    </div>
    <div className={s.chart}>
      {buckets.map(({ label, counts }, index) => <button key={label} className={s.column} aria-pressed={current === index}
        onFocus={() => setSelected(index)} onMouseEnter={() => setSelected(index)} onClick={() => setSelected(index)}
        aria-label={label + ', ' + counts.map((count, i) => series[i].label + ' ' + count).join(', ')}>
        <span className={s.bars} aria-hidden="true">{counts.map((count, i) => <span key={series[i].label} style={{ height: count ? (count / max * 100) + '%' : '2px' }} />)}</span>
        <span>{label}</span>
      </button>)}
    </div>
    <div className={s.legend}>
      <span>{buckets[current].label}{span > 1 && ' (5 days)'}</span>
      {series.map(({ label }, i) => <span key={label}><i />{label} <strong>{buckets[current].counts[i]}</strong></span>)}
    </div>
  </section>;
}
