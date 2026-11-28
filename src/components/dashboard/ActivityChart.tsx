'use client';

import { useState, type CSSProperties } from 'react';
import s from './dashboard.module.css';

type Series = { label: string; dates: string[] };

export function ActivityChart({ title, series }: { title: string; series: Series[] }) {
  const [range, setRange] = useState(7);
  const [selected, setSelected] = useState<number>();
  const [hidden, setHidden] = useState<string[]>([]);
  const visible = series.filter(item => !hidden.includes(item.label));
  const span = range === 7 ? 1 : 5;
  const now = new Date();
  const dateFormat = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });

  const buckets = Array.from({ length: range / span }, (_, index) => {
    const start = new Date(now);
    start.setHours(0, 0, 0, 0);
    start.setDate(start.getDate() - range + 1 + index * span);
    const end = new Date(start);
    end.setDate(end.getDate() + span);
    const last = new Date(end);
    last.setDate(last.getDate() - 1);
    return {
      label: dateFormat.format(start),
      period: span === 1 ? dateFormat.format(start) : dateFormat.format(start) + ' to ' + dateFormat.format(last),
      counts: series.map(({ dates }) => dates.filter(date => {
        const time = Date.parse(date);
        return time >= +start && time < +end;
      }).length),
    };
  });

  const active = selected ?? buckets.length - 1;
  const largest = Math.max(1, ...buckets.flatMap(bucket => bucket.counts.filter((_, index) => !hidden.includes(series[index].label))));
  const step = Math.max(1, Math.ceil(largest / 3));
  const max = step * 3;
  const total = buckets.reduce((sum, bucket) => sum + bucket.counts.reduce((subtotal, count, index) =>
    subtotal + (hidden.includes(series[index].label) ? 0 : count), 0), 0);

  function toggle(label: string) {
    if (hidden.includes(label)) setHidden(current => current.filter(item => item !== label));
    else if (visible.length > 1) setHidden(current => [...current, label]);
  }

  return (
    <section className={s.panel + ' ' + s.activity}>
      <div className={s.panelHead}>
        <div><h2>{title}</h2><p className={s.muted}>{total} {total === 1 ? 'record' : 'records'} in the last {range} days</p></div>
        <div className={s.segment} aria-label="Activity date range">
          {[7, 30].map(days => (
            <button key={days} aria-pressed={range === days} onClick={() => { setRange(days); setSelected(undefined); }}>{days} days</button>
          ))}
        </div>
      </div>

      {series.length > 1 && (
        <div className={s.seriesFilters} aria-label="Filter activity series">
          {series.map(({ label }, index) => (
            <button key={label} type="button" aria-pressed={!hidden.includes(label)}
              disabled={!hidden.includes(label) && visible.length === 1}
              style={{ '--series-color': 'var(--bar' + (index + 1) + ')' } as CSSProperties}
              onClick={() => toggle(label)}><i aria-hidden="true" />{label}</button>
          ))}
        </div>
      )}

      <div className={s.plot}>
        <div className={s.axis} aria-hidden="true">{[max, step * 2, step, 0].map(tick => <span key={tick}>{tick}</span>)}</div>
        <div className={s.plotColumns} key={range}>
          {buckets.map(({ label, period, counts }, index) => (
            <button key={label} className={s.plotColumn + ' motion-chart-trigger'} aria-pressed={active === index}
              onFocus={() => setSelected(index)} onMouseEnter={() => setSelected(index)} onClick={() => setSelected(index)}
              aria-label={period + ', ' + counts.map((count, i) => hidden.includes(series[i].label) ? '' : series[i].label + ' ' + count).filter(Boolean).join(', ')}>
              <span className={s.plotBars} aria-hidden="true">
                {counts.map((count, i) => !hidden.includes(series[i].label) && (
                  <i key={series[i].label} style={{
                    height: count ? (count / max * 100) + '%' : '2px',
                    background: 'var(--bar' + (i + 1) + ')',
                    opacity: count ? 1 : .28,
                    animationDelay: index * 45 + 'ms',
                  }} />
                ))}
              </span>
              <span>{label}</span>
              <span className="motion-chart-tooltip" aria-hidden="true">
                {period} · {counts.reduce((sum, count, i) => sum + (hidden.includes(series[i].label) ? 0 : count), 0)}
              </span>
            </button>
          ))}
        </div>
      </div>
      <div key={range + '-' + active} className={s.plotSelection + ' motion-chart-detail'} aria-label="Selected period">
        <strong>{buckets[active].period}</strong>
        {series.map(({ label }, index) => !hidden.includes(label) && (
          <span key={label}>{label} <b>{buckets[active].counts[index]}</b></span>
        ))}
      </div>
    </section>
  );
}
