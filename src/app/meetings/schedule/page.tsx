'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { CalendarDays, CheckCircle2, ClipboardList, Clock3, MapPin, Plus, Trash2, Upload, Users, Video } from 'lucide-react';
import { triggerGuestFreeze } from '@/components/guest/GuestModeBanner';
import s from './schedule.module.css';

type Owner = { id: string; name: string };
type Task = { id: string; title: string; ownerId: string; priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT'; dueDate: string };

function localDay(date: Date) {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()].map(part => String(part).padStart(2, '0')).join('-');
}

export default function ScheduleMeetingPage() {
  const [title, setTitle] = useState('');
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [duration, setDuration] = useState(45);
  const [team, setTeam] = useState('Engineering');
  const [location, setLocation] = useState('');
  const [notes, setNotes] = useState('');
  const [owners, setOwners] = useState<Owner[]>();
  const [ownersFailed, setOwnersFailed] = useState(false);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [meetingId, setMeetingId] = useState('');

  useEffect(() => {
    const next = new Date(Date.now() + 30 * 60_000);
    next.setMinutes(Math.ceil(next.getMinutes() / 15) * 15, 0, 0);
    setDate(localDay(next));
    setTime(next.toTimeString().slice(0, 5));

    const controller = new AbortController();
    fetch('/api/meetings/schedule', { signal: controller.signal })
      .then(async response => {
        if (!response.ok) throw new Error('Could not load owners');
        const result: { owners: Owner[] } = await response.json();
        setOwners(result.owners);
      })
      .catch(() => { if (!controller.signal.aborted) setOwnersFailed(true); });
    return () => controller.abort();
  }, []);

  const start = date && time ? new Date(date + 'T' + time) : undefined;
  const validStart = start && Number.isFinite(+start) ? start : undefined;
  const end = validStart && new Date(+validStart + duration * 60_000);
  const formatTime = (value: Date) => value.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const ready = tasks.filter(task => task.title.trim() && task.ownerId && task.dueDate >= date).length;

  function addTask() {
    const due = date ? new Date(date + 'T12:00') : new Date();
    due.setDate(due.getDate() + 3);
    const task: Task = { id: crypto.randomUUID(), title: '', ownerId: '', priority: 'MEDIUM', dueDate: localDay(due) };
    setTasks(current => [...current, task]);
  }

  function editTask(id: string, fields: Partial<Omit<Task, 'id'>>) {
    setTasks(current => current.map(task => task.id === id ? { ...task, ...fields } : task));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || meetingId) return;
    setError('');
    if (!title.trim() || !validStart || +validStart <= Date.now()) {
      setError('Enter a meeting title and choose a future date and time.');
      return;
    }
    if (ready !== tasks.length) {
      setError('Give every task a title, an owner, and a due date on or after the meeting date.');
      return;
    }
    setSaving(true);
    try {
      const response = await fetch('/api/meetings/schedule', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title, team, scheduledAt: validStart.toISOString(), durationMinutes: duration,
          locationOrLink: location, description: notes, tasks,
        }),
      });
      const result = await response.json();
      if (response.status === 403 && result.code === 'GUEST_READ_ONLY') {
        triggerGuestFreeze('Scheduling meetings and assigning tasks');
        return;
      }
      if (!response.ok || !result.meetingId) throw new Error(result.error || 'Unable to schedule the meeting.');
      setMeetingId(result.meetingId);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to schedule the meeting.');
    } finally {
      setSaving(false);
    }
  }

  if (meetingId) return (
    <div className={s.confirmation} role="status">
      <span className={s.successIcon}><CheckCircle2 size={28} /></span>
      <h1>Meeting scheduled</h1>
      <p>{title} is on the schedule{tasks.length > 0 ? ' with ' + tasks.length + (tasks.length === 1 ? ' task' : ' tasks') : ''}.</p>
      <div className={s.actions}>
        <Link className={s.primary + ' btn-indigo-glow'} href={'/meetings/' + meetingId}>View meeting</Link>
        <Link className={s.button} href="/meetings">All meetings</Link>
      </div>
    </div>
  );

  return (
    <div className={s.page}>
      <header className={s.header}>
        <div>
          <Link className={s.back} href="/meetings">Meetings</Link>
          <h1>Schedule a meeting</h1>
          <p>Set the time, add an agenda, and assign any follow-up work.</p>
        </div>
        <Link className={s.button} href="/meetings/upload"><Upload size={16} /> Upload a recording</Link>
      </header>

      <form className={s.layout} onSubmit={submit}>
        <fieldset className={s.formSections} disabled={saving}>
          <section className={s.panel} aria-labelledby="meeting-details">
            <div className={s.sectionHead}>
              <span className={s.icon}><Video size={20} /></span>
              <div><h2 id="meeting-details">Meeting details</h2><p>Choose when and where the group will meet.</p></div>
            </div>
            <div className={s.fields}>
              <label className={s.wide}>Meeting title
                <input value={title} onChange={event => setTitle(event.target.value)} placeholder="e.g. Weekly product sync" required maxLength={160} />
              </label>
              <label>Date<input type="date" value={date} onChange={event => setDate(event.target.value)} required /></label>
              <label>Start time<input type="time" value={time} onChange={event => setTime(event.target.value)} required /></label>
              <label>Duration
                <select value={duration} onChange={event => setDuration(Number(event.target.value))}>
                  {[15, 30, 45, 60, 90].map(value => <option key={value} value={value}>{value} minutes</option>)}
                </select>
              </label>
              <label>Team
                <select value={team} onChange={event => setTeam(event.target.value)}>
                  {['Engineering', 'Product & Design', 'DevOps & Cloud', 'Sales & Growth'].map(value => <option key={value}>{value}</option>)}
                </select>
              </label>
              <label className={s.wide}>Location or meeting link
                <input value={location} onChange={event => setLocation(event.target.value)} placeholder="Meetrix Live Room" maxLength={500} />
              </label>
              <label className={s.wide}>Agenda <small>Optional</small>
                <textarea value={notes} onChange={event => setNotes(event.target.value)} placeholder="What should attendees prepare or discuss?" rows={3} maxLength={4000} />
              </label>
            </div>
          </section>

          <section className={s.panel} aria-labelledby="meeting-tasks">
            <div className={s.sectionTop}>
              <div className={s.sectionHead}>
                <span className={s.icon}><ClipboardList size={20} /></span>
                <div><h2 id="meeting-tasks">Follow-up tasks</h2><p>Optional. Assigned work appears on the action board.</p></div>
              </div>
              <button className={s.button} type="button" onClick={addTask} disabled={!owners?.length || tasks.length >= 50}>
                <Plus size={17} /> Add task
              </button>
            </div>
            {!tasks.length && <p className={s.empty}>{ownersFailed ? 'The assignee list could not be loaded. You can still schedule the meeting.' :
              !owners ? 'Loading assignees...' : owners.length ? 'No follow-up tasks added.' : 'No workspace owners are available for assignment.'}</p>}
            {tasks.map((task, index) => (
              <fieldset className={s.task} key={task.id}>
                <legend>Task {index + 1}</legend>
                <button className={s.remove} type="button" onClick={() => setTasks(current => current.filter(item => item.id !== task.id))}
                  aria-label={'Remove task ' + (index + 1)}><Trash2 size={16} /></button>
                <div className={s.fields}>
                  <label className={s.wide}>Task title
                    <input value={task.title} onChange={event => editTask(task.id, { title: event.target.value })}
                      placeholder="e.g. Share the revised project plan" maxLength={200} required autoFocus />
                  </label>
                  <label className={s.wide}>Assignee
                    <select value={task.ownerId} onChange={event => editTask(task.id, { ownerId: event.target.value })} required>
                      <option value="">Select a workspace owner</option>
                      {owners?.map(owner => <option key={owner.id} value={owner.id}>{owner.name}</option>)}
                    </select>
                  </label>
                  <label>Priority
                    <select value={task.priority} onChange={event => editTask(task.id, { priority: event.target.value as Task['priority'] })}>
                      {(['LOW', 'MEDIUM', 'HIGH', 'URGENT'] as const).map(value => <option key={value} value={value}>{value[0] + value.slice(1).toLowerCase()}</option>)}
                    </select>
                  </label>
                  <label>Due date<input type="date" value={task.dueDate} min={date} onChange={event => editTask(task.id, { dueDate: event.target.value })} required /></label>
                </div>
              </fieldset>
            ))}
          </section>
        </fieldset>

        <aside className={s.summary} aria-label="Meeting preview">
          <div className={s.summaryTop}>
            <span><CalendarDays size={17} /> Meeting preview</span>
            <h2>{title.trim() || 'Untitled meeting'}</h2>
            <p>{validStart ? validStart.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' }) : 'Choose a date and time'}</p>
          </div>
          <div className={s.summaryBody}>
            <ul>
              <li><Clock3 size={17} /><span>{validStart && end ? formatTime(validStart) + ' to ' + formatTime(end) : 'Time not selected'}<small> ? {duration} min</small></span></li>
              <li><Users size={17} /><span>{team}</span></li>
              <li><MapPin size={17} /><span>{location.trim() || 'Meetrix Live Room'}</span></li>
              <li><ClipboardList size={17} /><span>{tasks.length ? ready + ' of ' + tasks.length + ' tasks ready' : 'No tasks to assign'}</span></li>
            </ul>
            {error && <p className={s.error} role="alert">{error}</p>}
            <button className={s.primary + ' btn-indigo-glow'} type="submit" disabled={saving}>
              <CalendarDays size={17} /> {saving ? 'Scheduling...' : 'Schedule meeting'}
            </button>
            <Link className={s.cancel} href="/meetings">Cancel</Link>
          </div>
        </aside>
      </form>
    </div>
  );
}
