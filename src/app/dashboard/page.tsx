'use client';

import { NumberTicker } from '@/components/ui/Motion';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Calendar, CheckCircle2, ClipboardList, Clock3, GitCommit, Mic, Plus, RefreshCw, Upload, Video } from 'lucide-react';
import { ActivityChart } from '@/components/dashboard/ActivityChart';
import s from '@/components/dashboard/dashboard.module.css';
import view from './workspace.module.css';

type Entry = { id: string; title: string; status: string; createdAt: string };
type Meeting = Entry & { scheduledAt?: string };
type Task = Entry & { dueDate?: string; assigneeId?: string; owner?: { userId?: string } };
type Snapshot = { meetings: Meeting[]; decisions: Entry[]; tasks: Task[]; userId?: string };
const filters = [{ id: 'all', label: 'Open' }, { id: 'mine', label: 'Assigned to me' }, { id: 'overdue', label: 'Overdue' }] as const;
const dateTime = (date: string) => new Date(date).toLocaleString(undefined, {
  weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
});

function timeUntil(minutes: number) {
  if (minutes < 1) return 'Starting now';
  if (minutes < 60) return 'In ' + minutes + ' min';
  if (minutes < 1440) return 'In ' + Math.floor(minutes / 60) + ' hr' + (minutes % 60 ? ' ' + minutes % 60 + ' min' : '');
  const days = Math.floor(minutes / 1440);
  return 'In ' + days + (days === 1 ? ' day' : ' days');
}

export default function DashboardPage() {
  const [data, setData] = useState<Snapshot>();
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [filter, setFilter] = useState<typeof filters[number]['id']>('all');
  const [now, setNow] = useState<number>();
  const [refreshed, setRefreshed] = useState<Date>();

  const refresh = useCallback(async (signal?: AbortSignal) => {
    setStatus('loading');
    try {
      const response = await fetch('/api/dashboard', { signal, cache: 'no-store' });
      if (!response.ok) throw new Error('Workspace request failed');
      const snapshot: Snapshot = await response.json();
      if (signal?.aborted) return;
      setData(snapshot);
      setRefreshed(new Date());
      setStatus('ready');
    } catch {
      if (!signal?.aborted) setStatus('error');
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const tick = () => setNow(Date.now());
    tick();
    const timer = setInterval(tick, 30_000);
    void refresh(controller.signal);
    return () => {
      controller.abort();
      clearInterval(timer);
    };
  }, [refresh]);

  const today = now === undefined ? undefined : new Date(now);
  const day = today ? [today.getFullYear(), today.getMonth() + 1, today.getDate()]
    .map(part => String(part).padStart(2, '0')).join('-') : '';
  const upcoming = (data?.meetings ?? []).flatMap(meeting => {
    const time = meeting.scheduledAt ? Date.parse(meeting.scheduledAt) : NaN;
    return meeting.status === 'SCHEDULED' && now !== undefined && time >= now && meeting.scheduledAt
      ? [{ ...meeting, time, date: meeting.scheduledAt }] : [];
  }).sort((a, b) => a.time - b.time);
  const next = upcoming[0];
  const tasks = data?.tasks ?? [];
  const open = tasks.filter(task => ['OPEN', 'IN_PROGRESS'].includes(task.status));
  const completed = tasks.filter(task => task.status === 'COMPLETED').length;
  const isOverdue = (task: Task) => Boolean(day && task.dueDate && task.dueDate.slice(0, 10) < day);
  const overdue = open.filter(isOverdue);
  const mine = open.filter(task => data?.userId &&
    [task.assigneeId, task.owner?.userId].includes(data.userId));
  const queue = (filter === 'mine' ? mine : filter === 'overdue' ? overdue : open)
    .slice().sort((a, b) => (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999'));
  const review = (data?.decisions ?? []).filter(decision => ['STALE', 'UNACTED_ALERT'].includes(decision.status)).length;
  const progress = completed + open.length ? Math.round(completed * 100 / (completed + open.length)) : 0;

  return (
    <div className={s.workspace + ' ' + view.workspace}>
      <header className={view.heading}>
        <div>
          {today && <p className={view.date}>{today.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</p>}
          <h1>Workspace overview</h1>
          <p className={s.muted}>Plan meetings and keep decisions and follow-up work moving.</p>
        </div>
        <div className={view.commands}>
          <Link href="/meetings/live" className={s.button}><Mic size={16} /> Record live</Link>
          <Link href="/meetings/schedule" className={view.primary + ' btn-indigo-glow'}><Plus size={18} /> Schedule meeting</Link>
        </div>
      </header>

      <div className={view.focusGrid}>
        <section className={view.nextMeeting}>
          <div className={view.nextLabel}><Video size={18} /> Next meeting</div>
          <h2>{next?.title ?? (!data ? 'Loading your schedule' : 'Your calendar is clear')}</h2>
          {next ? (
            <div className={view.nextMeta}>
              <span><Calendar size={16} />{dateTime(next.date)}</span>
              <span className={view.countdown}><Clock3 size={15} />{timeUntil(Math.ceil((next.time - (now ?? next.time)) / 60_000))}</span>
            </div>
          ) : data && <p>Set time aside for the next conversation.</p>}
          <div className={view.commands}>
            <Link className={view.lightButton} href={next ? '/meetings/' + next.id : '/meetings/schedule'}>
              {next ? 'View meeting' : 'Plan a meeting'}
            </Link>
            <Link className={view.quietButton} href="/meetings/upload"><Upload size={16} /> Upload recording</Link>
          </div>
        </section>

        <section className={s.panel + ' ' + view.progress}>
          <div className={s.panelHead}><h2>Task progress</h2><CheckCircle2 size={19} /></div>
          <p className={view.bigNumber}>{data ? progress + '%' : '?'}</p>
          <p className={s.muted}>{data ? completed + ' of ' + (open.length + completed) + ' tracked tasks complete' : 'Loading task totals'}</p>
          <div className={view.meter} role="progressbar" aria-label="Tasks completed" aria-valuenow={progress}>
            <span style={{ width: progress + '%' }} />
          </div>
          <a href="#action-queue" className={view.overdue} onClick={() => setFilter('overdue')}>
            <Clock3 size={15} />{data ? overdue.length + ' overdue' : 'Overdue tasks'}
          </a>
        </section>
      </div>

      <div className={s.metrics + ' ' + view.metrics} aria-label="Workspace totals">
        {[
          { label: 'Upcoming meetings', value: upcoming.length, icon: Calendar, href: '/meetings' },
          { label: 'Open action items', value: open.length, icon: ClipboardList, href: '/action-items' },
          { label: 'Decisions to review', value: review, icon: GitCommit, href: '/decisions' },
        ].map(({ label, value, icon: Icon, href }) => (
          <Link href={href} className={s.metric + ' ' + view.metric} key={label}>
            <span className={view.metricIcon}><Icon size={18} /></span>
            <span>{label}<strong>{data ? <NumberTicker value={value} /> : '?'}</strong></span>
          </Link>
        ))}
      </div>

      <div className={view.utility}>
        <p className={s.muted} role="status">
          {status === 'loading' ? 'Refreshing workspace?' : status === 'error' ? 'Workspace data could not be refreshed.' :
            refreshed ? 'Updated ' + refreshed.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : ''}
        </p>
        <button className={s.button} disabled={status === 'loading'} onClick={() => void refresh()}>
          <RefreshCw size={15} className={status === 'loading' ? view.spinning : undefined} /> Refresh
        </button>
      </div>

      <div className={view.detailGrid}>
        {data ? <ActivityChart title="Workspace activity" series={[
          { label: 'Meetings', dates: data.meetings.map(entry => entry.createdAt) },
          { label: 'Decisions', dates: data.decisions.map(entry => entry.createdAt) },
          { label: 'Action items', dates: tasks.map(entry => entry.createdAt) },
        ]} /> : <section className={s.panel}><h2>Workspace activity</h2><p className={s.muted}>{status === 'error' ? 'Refresh to try again.' : 'Loading activity?'}</p></section>}
        <section className={s.panel}>
          <div className={s.panelHead}><h2>Upcoming schedule</h2><Link href="/meetings">All meetings</Link></div>
          <ul className={s.rows}>
            {upcoming.slice(0, 4).map(meeting => (
              <li key={meeting.id}><span className={view.meetingDate}><small>{new Date(meeting.time).toLocaleDateString(undefined, { month: 'short' })}</small>
                <strong>{new Date(meeting.time).getDate()}</strong></span>
                <div><Link href={'/meetings/' + meeting.id}>{meeting.title}</Link><p>{dateTime(meeting.date)}</p></div>
              </li>
            ))}
          </ul>
          {data && !upcoming.length && <p className={view.empty}>No upcoming meetings.</p>}
        </section>
      </div>

      <section className={s.panel + ' ' + view.taskPanel} id="action-queue">
        <div className={s.panelHead}>
          <h2>Action queue</h2>
          <div className={s.segment} aria-label="Action queue filter">
            {filters.map(item => <button key={item.id} aria-pressed={filter === item.id} onClick={() => setFilter(item.id)}>{item.label}</button>)}
          </div>
        </div>
        <div className={view.queue} key={filter}>
          <ul className={s.rows}>
            {queue.slice(0, 6).map(task => (
              <li key={task.id}>
                <ClipboardList size={18} />
                <div><strong>{task.title}</strong>
                  <p>{task.dueDate ? 'Due ' + new Date(task.dueDate).toLocaleDateString(undefined, { timeZone: 'UTC' }) : 'No due date'}</p></div>
                <span className={s.badge + (isOverdue(task) ? ' ' + view.late : '')}>
                  {isOverdue(task) ? 'Overdue' : task.status === 'IN_PROGRESS' ? 'In progress' : 'Open'}
                </span>
              </li>
            ))}
          </ul>
          {data && !queue.length && <p className={view.empty}>{filter === 'overdue' ? 'No overdue tasks.' : 'No open tasks in this view.'}</p>}
        </div>
        <Link href="/action-items" className={s.textLink}>Open action board</Link>
      </section>
    </div>
  );
}
