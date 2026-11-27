'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Calendar, ClipboardList, GitCommit, Mic, Plus, RefreshCw, Upload, Video } from 'lucide-react';
import { ScheduleMeetingModal } from '@/components/meetings/ScheduleMeetingModal';
import { ActivityChart } from '@/components/dashboard/ActivityChart';
import s from '@/components/dashboard/dashboard.module.css';

type Entry = { id: string; title: string; status: string; createdAt: string };
type Meeting = Entry & { scheduledAt?: string };
type Task = Entry & { dueDate?: string; assigneeId?: string; owner?: { userId?: string } };
type Snapshot = { meetings: Meeting[]; decisions: Entry[]; tasks: Task[]; userId?: string; preview: boolean };

export default function DashboardPage() {
  const [schedule, setSchedule] = useState(false);
  const [data, setData] = useState<Snapshot>();
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [mine, setMine] = useState(false);

  const refresh = useCallback(async (signal?: AbortSignal) => {
    setStatus('loading');
    try {
      const [meetings, decisions, tasks, profile] = await Promise.all(
        ['/api/meetings', '/api/decisions', '/api/action-items', '/api/user/profile'].map(async url => {
          const response = await fetch(url, { signal, cache: 'no-store' });
          if (!response.ok) throw new Error('Workspace request failed');
          return response.json();
        })
      );
      if (signal?.aborted) return;
      setData({ meetings: meetings.meetings, decisions: decisions.decisions, tasks: tasks.actionItems,
        userId: profile.user?.id, preview: meetings.isMock || decisions.isMock || tasks.isMock });
      setStatus('ready');
    } catch {
      if (!signal?.aborted) setStatus('error');
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void refresh(controller.signal);
    return () => controller.abort();
  }, [refresh]);

  const upcoming = (data?.meetings ?? []).filter(m => m.status === 'SCHEDULED' && m.scheduledAt &&
    +new Date(m.scheduledAt) >= Date.now()).sort((a, b) => +new Date(a.scheduledAt!) - +new Date(b.scheduledAt!));
  const open = (data?.tasks ?? []).filter(task => ['OPEN', 'IN_PROGRESS'].includes(task.status));
  const review = (data?.decisions ?? []).filter(decision => ['STALE', 'UNACTED_ALERT'].includes(decision.status));
  const queue = open.filter(task => !mine || (data?.userId && [task.assigneeId, task.owner?.userId].includes(data.userId)))
    .sort((a, b) => (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999'));

  return <div className={s.workspace}>
    <header className={s.hero}>
      <div><div className={s.eyebrow}><Calendar size={16} /> Meeting workspace</div>
        <h1>Workspace overview</h1>
        <p>See what?s coming up, what was decided, and what needs follow-through.</p>
        <div className={s.actions}>
          <button className={s.primary} onClick={() => setSchedule(true)}><Plus size={17} /> Schedule meeting</button>
          <Link href="/meetings/live"><Mic size={17} /> Record live</Link>
          <Link href="/meetings/upload"><Upload size={17} /> Upload audio</Link>
        </div>
      </div>
      <div className={s.heroMark} aria-hidden="true"><Video size={80} strokeWidth={1} /></div>
    </header>
    <div className={s.panelHead}>
      <p className={s.muted} role="status">{status === 'loading' ? 'Loading workspace?' : status === 'error' ? 'Workspace data could not be refreshed.' : data?.preview ? 'Some sections include sample records.' : ''}</p>
      <button className={s.button} disabled={status === 'loading'} onClick={() => void refresh()}><RefreshCw size={15} /> Refresh</button>
    </div>
    <div className={s.metrics}>
      {[
        { label: 'Upcoming meetings', value: upcoming.length, icon: Calendar, href: '/meetings' },
        { label: 'Open action items', value: open.length, icon: ClipboardList, href: '/action-items' },
        { label: 'Decisions to review', value: review.length, icon: GitCommit, href: '/decisions' },
      ].map(({ label, value, icon: Icon, href }) =>
        <Link href={href} className={s.metric} key={label}><Icon size={20} /><span>{label}</span><strong>{data ? value : '?'}</strong></Link>)}
    </div>
    <div className={s.split}>
      {data ? <ActivityChart title="Workspace activity" series={[
        { label: 'Meetings', dates: data.meetings.map(entry => entry.createdAt) },
        { label: 'Decisions', dates: data.decisions.map(entry => entry.createdAt) },
        { label: 'Action items', dates: data.tasks.map(entry => entry.createdAt) },
      ]} /> : <section className={s.panel}><h2>Workspace activity</h2></section>}
      <section className={s.panel}>
        <div className={s.panelHead}><h2>Coming up</h2><Link href="/meetings">View meetings</Link></div>
        <ul className={s.rows}>{upcoming.slice(0, 4).map(m => <li key={m.id}><Calendar size={18} />
          <div><Link href={'/meetings/' + m.id}>{m.title}</Link><p>{new Date(m.scheduledAt!).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}</p></div>
        </li>)}</ul>
        {data && !upcoming.length && <p className={s.muted}>No upcoming meetings scheduled.</p>}
      </section>
    </div>
    <section className={s.panel}>
      <div className={s.panelHead}>
        <div><h2>Action queue</h2>{data && <p className={s.muted}>{data.tasks.filter(task => task.status === 'COMPLETED').length} completed across the workspace</p>}</div>
        <div className={s.segment} aria-label="Task ownership">
          <button aria-pressed={!mine} onClick={() => setMine(false)}>Workspace</button>
          <button aria-pressed={mine} onClick={() => setMine(true)}>Assigned to me</button>
        </div>
      </div>
      <ul className={s.rows}>{queue.slice(0, 5).map(task => <li key={task.id}><ClipboardList size={18} />
        <div><strong>{task.title}</strong><p>{task.dueDate ? 'Due ' + new Date(task.dueDate).toLocaleDateString() : 'No due date'}</p></div>
        <span className={s.badge}>{task.status.replaceAll('_', ' ')}</span></li>)}</ul>
      {data && !queue.length && <p className={s.muted}>No open items in this view.</p>}
      <Link href="/action-items" className={s.textLink}>Open action board</Link>
    </section>
    <ScheduleMeetingModal isOpen={schedule} onClose={() => setSchedule(false)} onSuccess={() => void refresh()} />
  </div>;
}
