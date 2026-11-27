'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Activity, CheckCircle2, CircleAlert, Clock3, Database, History, LayoutGrid, LogOut, RefreshCw, Search, ShieldCheck, Users } from 'lucide-react';
import { MeetrixLogo } from '@/components/brand/MeetrixLogo';
import { ActivityChart } from '@/components/dashboard/ActivityChart';
import s from '@/components/dashboard/dashboard.module.css';
import control from './admin-control.module.css';

const sections = [
  { id: 'overview', label: 'System overview', description: 'Monitor meeting intake, processing outcomes, and recent admin activity.', icon: LayoutGrid },
  { id: 'pipeline', label: 'Meeting pipeline', description: 'Inspect processing status and troubleshoot failed meetings.', icon: Activity },
  { id: 'members', label: 'Member directory', description: 'Find workspace members and review their roles.', icon: Users },
  { id: 'governance', label: 'Governance & audit', description: 'Manage integration credentials, duplicate decisions, and audit records.', icon: History },
] as const;
type Section = typeof sections[number]['id'];
type Meeting = { id: string; title: string; status: string; processingError?: string; durationSeconds?: number; createdAt: string };
type Member = { id: string; name?: string; email: string; role: string; createdAt: string };
type Decision = { id: string; title: string; originMeeting: { title: string } };
type Integration = { provider: string; enabled: boolean; _count: number };
type Log = { id: string; adminName: string; action: string; targetResource: string; details: string; createdAt: string };
type Snapshot = { users: Member[]; meetings: Meeting[]; decisions: Decision[]; integrations: Integration[]; logs: Log[] };

const processingStatuses = new Set(['UPLOADING', 'RECORDING', 'TRANSCRIBED', 'PROCESSING']);

function statusTone(status: string) {
  if (status === 'FAILED') return 'failed';
  if (status === 'ANALYZED') return 'success';
  if (processingStatuses.has(status)) return 'progress';
  return 'neutral';
}

function StatusBadge({ status }: { status: string }) {
  return <span className={s.badge + ' ' + control.status} data-tone={statusTone(status)}>{status.replaceAll('_', ' ')}</span>;
}

export default function AdminDashboardPage() {
  const [section, setSection] = useState<Section>('overview');
  const [data, setData] = useState<Snapshot>();
  const [updatedAt, setUpdatedAt] = useState<Date>();
  const [loading, setLoading] = useState(true);
  const [autoRefresh, setAutoRefresh] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [notice, setNotice] = useState('');
  const [pending, setPending] = useState(false);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('');
  const [newestFirst, setNewestFirst] = useState(true);
  const [keep, setKeep] = useState('');
  const [duplicate, setDuplicate] = useState('');

  const refresh = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setLoadError('');
    try {
      const [stats, audit] = await Promise.all(['/api/admin/stats', '/api/admin/logs'].map(async url => {
        const response = await fetch(url, { signal, cache: 'no-store' });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error ?? 'Unable to load console data');
        return result;
      }));
      if (!signal?.aborted) {
        setData({ ...stats, logs: audit.logs });
        setUpdatedAt(new Date());
      }
    } catch (error) {
      if (!signal?.aborted) setLoadError(error instanceof Error ? error.message : 'Unable to load console data');
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void refresh(controller.signal);
    return () => controller.abort();
  }, [refresh]);

  useEffect(() => {
    if (!autoRefresh || loading || pending) return;
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') void refresh();
    }, 45_000);
    return () => clearInterval(interval);
  }, [autoRefresh, loading, pending, refresh]);

  const open = (next: Section, status = '') => {
    setSection(next);
    setQuery('');
    setFilter(status);
  };

  async function runAction(url: string, method: string, confirmation: string, payload?: object) {
    if (!window.confirm(confirmation)) return;
    setPending(true);
    setNotice('');
    try {
      const response = await fetch(url, { method, ...(payload && {
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
      }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? 'Operation failed');
      setNotice(result.message);
      if (url.endsWith('/merge')) { setKeep(''); setDuplicate(''); }
      await refresh();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Operation failed');
    } finally {
      setPending(false);
    }
  }

  const meetings = data?.meetings ?? [];
  const members = data?.users ?? [];
  const failed = meetings.filter(m => m.status === 'FAILED');
  const analyzed = meetings.filter(m => m.status === 'ANALYZED');
  const processing = meetings.filter(m => processingStatuses.has(m.status));
  const visibleMeetings = meetings.filter(m => (!filter || (filter === 'IN_PIPELINE' ? processingStatuses.has(m.status) : filter === 'OTHER' ? statusTone(m.status) === 'neutral' : m.status === filter)) && m.title.toLowerCase().includes(query.toLowerCase()));
  const visibleMembers = members.filter(m => (!filter || m.role === filter) && ((m.name ?? '') + ' ' + m.email).toLowerCase().includes(query.toLowerCase()));
  const filters = Array.from(new Set(section === 'pipeline' ? meetings.map(m => m.status) : members.map(m => m.role))).sort();

  const recentLogs = data?.logs ?? [];
  const auditMatches = recentLogs.filter(log =>
    [log.action.replaceAll('_', ' '), log.targetResource, log.adminName, log.details].some(value =>
      (value ?? '').toLowerCase().includes(query.trim().toLowerCase())));
  const activeSection = sections.find(item => item.id === section)!;
  const other = meetings.length - analyzed.length - processing.length - failed.length;
  const groups = [
    { label: 'Analyzed', count: analyzed.length, tone: 'success', filter: 'ANALYZED' },
    { label: 'In pipeline', count: processing.length, tone: 'progress', filter: 'IN_PIPELINE' },
    { label: 'Failed', count: failed.length, tone: 'failed', filter: 'FAILED' },
    { label: 'Other', count: other, tone: 'neutral', filter: 'OTHER' },
  ];
  let segmentEnd = 0;
  const segments = groups.filter(group => group.count).map(({ count, tone }) => {
    const start = segmentEnd;
    segmentEnd += count / meetings.length * 100;
    return 'var(--status-' + tone + ') ' + start + '% ' + segmentEnd + '%';
  });

  return <div className={s.admin + ' ' + control.control}>
    <aside className={s.rail + ' ' + control.sidebar}>
      <div className={control.brand}>
        <MeetrixLogo size="md" variant="light" />
        <span className={control.adminLabel}><ShieldCheck size={14} /> Admin console</span>
      </div>
      <nav aria-label="Administration">
        {sections.map(({ id, label, icon: Icon }) => <button key={id} aria-current={section === id ? 'page' : undefined} onClick={() => open(id)}><span className={control.navIcon}><Icon size={17} /></span>{label}</button>)}
      </nav>
      <div className={s.railActions}>
        <Link href="/dashboard"><LayoutGrid size={16} /> Open workspace</Link>
        <button onClick={async () => {
          const response = await fetch('/api/auth/logout', { method: 'POST' }).catch(() => null);
          if (response?.ok) window.location.assign('/');
          else setNotice('Could not sign out. Try again.');
        }}><LogOut size={16} /> Sign out</button>
      </div>
    </aside>
    <main className={s.console + ' ' + control.console}>
      <header className={s.consoleHeader + ' ' + control.heading}>
        <div>
          <div className={s.eyebrow + ' ' + control.eyebrow}><ShieldCheck size={15} /> Administration</div>
          <h1>{activeSection.label}</h1>
          <p>{activeSection.description}</p>
        </div>
        <div className={control.sync}>
          <button type="button" className={control.auto} aria-pressed={autoRefresh} onClick={() => setAutoRefresh(current => !current)}>
            <span /> Auto-refresh {autoRefresh ? 'on' : 'off'}
          </button>
          <button className={control.primary + ' btn-indigo-glow'} disabled={loading || pending} onClick={() => void refresh()}>
            <RefreshCw size={16} className={loading ? control.refreshing : undefined} />
            {loading ? 'Refreshing' : 'Refresh data'}
          </button>
          {updatedAt && <small>Updated at {updatedAt.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</small>}
        </div>
      </header>
      {(loading || loadError || notice) && (
        <p className={s.notice} role="status">{[notice, loadError, loading && 'Loading console data...'].filter(Boolean).join(' ')}</p>
      )}

      {data && <div className={s.section} key={section}>
        {section === 'overview' && <>
          <div className={control.operations}>
            <section className={control.spotlight}>
              <div className={control.spotlightLabel}><Activity size={17} /> Pipeline triage</div>
              <h2>{failed.length ? failed.length + (failed.length === 1 ? ' job needs attention' : ' jobs need attention') : 'No failed jobs'}</h2>
              <p>{processing.length ? processing.length + (processing.length === 1 ? ' meeting in progress' : ' meetings in progress') : 'No meetings currently processing'}.</p>
              <button className={control.spotlightButton} onClick={() => open('pipeline', failed.length ? 'FAILED' : '')}>
                {failed.length ? 'Review failed jobs' : 'Open meeting pipeline'}
              </button>
            </section>
            <section className={s.panel + ' ' + control.distributionPanel}>
              <h2>Pipeline breakdown</h2>
              <p className={s.muted}>All-time meeting status</p>
              <div className={control.distribution}>
                <div className={control.ring} style={{ background: segments.length ? 'conic-gradient(' + segments.join(', ') + ')' : 'var(--border)' }}>
                  <span><strong>{meetings.length}</strong>meetings</span>
                </div>
                <div className={control.legend}>
                  {groups.map(group => (
                    <button key={group.filter} data-tone={group.tone} onClick={() => open('pipeline', group.filter)}>
                      <i aria-hidden="true" /><span>{group.label}</span><strong>{group.count}</strong>
                    </button>
                  ))}
                </div>
              </div>
            </section>
          </div>
          <div className={s.metrics + ' ' + control.metrics}>
            {[
              { label: 'Analyzed meetings', value: analyzed.length, icon: Database, tone: 'success', detail: 'Completed analysis', action: () => open('pipeline', 'ANALYZED') },
              { label: 'In pipeline', value: processing.length, icon: Activity, tone: 'progress', detail: 'Upload, recording, or processing', action: () => open('pipeline', 'IN_PIPELINE') },
              { label: 'Failed jobs', value: failed.length, icon: CircleAlert, tone: 'failed', detail: failed.length ? 'Review processing errors' : 'No failures recorded', action: () => open('pipeline', 'FAILED') },
              { label: 'Workspace members', value: members.length, icon: Users, tone: 'neutral', detail: 'View people and roles', action: () => open('members') },
            ].map(({ label, value, icon: Icon, tone, detail, action }) => (
              <button key={label} className={s.metric + ' ' + control.card} data-tone={tone} onClick={action}>
                <span>{label}</span><span className={control.tileIcon}><Icon size={20} /></span>
                <strong>{value}</strong><small>{detail}</small>
              </button>
            ))}
          </div>
          <div className={control.chartRow}>
            <ActivityChart title="Meeting intake" series={[{ label: 'Meetings created', dates: meetings.map(m => m.createdAt) }]} />
            <section className={s.panel}>
              <div className={s.panelHead}><h2>Processing failures</h2><button className={s.button} onClick={() => open('pipeline', 'FAILED')}>Review jobs</button></div>
              {failed.length ? (
                <ul className={s.rows}>
                  {failed.slice(0, 4).map(meeting => (
                    <li key={meeting.id}><CircleAlert size={18} /><div><strong>{meeting.title}</strong><p>{meeting.processingError || 'No error details recorded.'}</p></div></li>
                  ))}
                </ul>
              ) : <p className={control.empty}><CheckCircle2 size={18} /> No failed meetings.</p>}
            </section>
          </div>
          <section className={s.panel + ' ' + control.activityPanel}>
              <div className={s.panelHead}><h2>Recent admin activity</h2><button className={s.button} onClick={() => open('governance')}>View audit log</button></div>
              {data.logs.length ? (
                <ul className={s.rows}>
                  {data.logs.slice(0, 3).map(log => (
                    <li key={log.id}><History size={17} /><div><strong>{log.action.replaceAll('_', ' ')}</strong><p>{log.targetResource} ? {log.adminName}</p><time dateTime={log.createdAt}>{new Date(log.createdAt).toLocaleString()}</time></div></li>
                  ))}
                </ul>
              ) : <p className={control.empty}><Clock3 size={18} /> No admin actions recorded.</p>}
          </section>
        </>}

        {(section === 'pipeline' || section === 'members') && <section className={s.panel}>
          <div className={s.toolbar}>
            <input aria-label={section === 'pipeline' ? 'Search meetings' : 'Search members'} placeholder={section === 'pipeline' ? 'Search meeting titles' : 'Search name or email'} value={query} onChange={e => setQuery(e.target.value)} />
            <select aria-label={section === 'pipeline' ? 'Meeting status' : 'Member role'} value={filter} onChange={e => setFilter(e.target.value)}>
              <option value="">All {section === 'pipeline' ? 'statuses' : 'roles'}</option>
              {filter && !filters.includes(filter) && <option value={filter}>{filter === 'IN_PIPELINE' ? 'In pipeline' : filter === 'OTHER' ? 'Other statuses' : filter}</option>}
              {filters.map(value => <option key={value}>{value}</option>)}
            </select>
            {section === 'pipeline' && <button className={s.button} onClick={() => setNewestFirst(!newestFirst)}>{newestFirst ? 'Newest first' : 'Oldest first'}</button>}
          </div>
          <p className={s.muted + ' ' + control.recordCount} aria-live="polite">
            {section === 'pipeline' ? visibleMeetings.length + ' of ' + meetings.length + ' meetings' : visibleMembers.length + ' of ' + members.length + ' members'}
          </p>
          <div className={s.tableWrap}>
            {section === 'pipeline' ? <table className={s.table}>
              <thead><tr><th>Meeting</th><th>Status</th><th>Audio</th><th>Created</th><th>Actions</th></tr></thead>
              <tbody>{(newestFirst ? visibleMeetings : [...visibleMeetings].reverse()).map(m => <tr key={m.id}>
                <td><strong>{m.title}</strong>{m.processingError && <p>{m.processingError}</p>}</td>
                <td><StatusBadge status={m.status} /></td><td>{m.durationSeconds ? Math.round(m.durationSeconds / 60) + ' min' : '?'}</td>
                <td>{new Date(m.createdAt).toLocaleDateString()}</td>
                <td><button className={s.danger + ' ' + control.danger} disabled={pending || loading} onClick={() => void runAction('/api/admin/meetings/' + m.id, 'DELETE', 'Permanently delete "' + m.title + '" and its related records?')}>Delete</button></td>
              </tr>)}</tbody>
            </table> : <table className={s.table}>
              <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Joined</th></tr></thead>
              <tbody>{visibleMembers.map(m => <tr key={m.id}>
                <td><strong>{m.name || m.email.split('@')[0]}</strong></td><td>{m.email}</td>
                <td><StatusBadge status={m.role} /></td><td>{new Date(m.createdAt).toLocaleDateString()}</td>
              </tr>)}</tbody>
            </table>}
          </div>
          {!(section === 'pipeline' ? visibleMeetings.length : visibleMembers.length) && <p className={s.muted}>No records match the current filters.</p>}
        </section>}

        {section === 'governance' && <>
          <section className={s.panel}>
            <h2>Merge duplicate decisions</h2>
            <p className={s.muted}>Move linked work and follow-through records to the decision you keep.</p>
            <div className={s.toolbar}>
              <select aria-label="Decision to keep" value={keep} onChange={e => setKeep(e.target.value)}>
                <option value="">Decision to keep</option>
                {data.decisions.map(d => <option key={d.id} value={d.id}>{d.title} ? {d.originMeeting.title}</option>)}
              </select>
              <select aria-label="Duplicate decision" value={duplicate} onChange={e => setDuplicate(e.target.value)}>
                <option value="">Duplicate decision</option>
                {data.decisions.filter(d => d.id !== keep).map(d => <option key={d.id} value={d.id}>{d.title} ? {d.originMeeting.title}</option>)}
              </select>
              <button className={s.button} disabled={pending || loading || !keep || !duplicate || keep === duplicate} onClick={() => void runAction('/api/admin/decisions/merge', 'POST', 'Merge these decisions and permanently remove the duplicate?', { primaryDecisionId: keep, secondaryDecisionId: duplicate })}>Merge</button>
            </div>
          </section>
          <section className={s.panel}>
            <div className={s.panelHead}><h2>Integration credentials</h2><Link href="/settings/integrations">Configure integrations</Link></div>
            <ul className={s.rows}>{data.integrations.map(i => <li key={i.provider + i.enabled}>
              <div><strong>{i.provider}</strong><p>{i._count} {i.enabled ? 'enabled' : 'disabled'} configuration(s)</p></div>
              {i.enabled && <button className={s.danger + ' ' + control.danger} disabled={pending || loading} onClick={() => void runAction('/api/admin/integrations/revoke', 'POST', 'Revoke all ' + i.provider + ' configurations?', { provider: i.provider })}>Revoke credentials</button>}
            </li>)}</ul>
            {!data.integrations.length && <p className={s.muted}>No integrations configured.</p>}
          </section>
          <section className={s.panel}>
            <div className={s.panelHead}>
              <div><h2>Admin audit trail</h2><p className={s.muted}>{auditMatches.length} of {recentLogs.length} records</p></div>
              <label className={control.auditSearch}><Search size={16} /><input aria-label="Search audit log" placeholder="Find action or administrator" value={query} onChange={event => setQuery(event.target.value)} /></label>
            </div>
            <ul className={s.rows}>{auditMatches.map(log => <li key={log.id}><History size={17} />
              <div><strong>{log.action.replaceAll('_', ' ')} ? {log.targetResource}</strong><p>{log.details}</p>
                <p>{log.adminName} ? {new Date(log.createdAt).toLocaleString()}</p></div>
            </li>)}</ul>
            {!auditMatches.length && <p className={control.empty}>{recentLogs.length ? 'No audit records match this search.' : 'No admin actions recorded.'}</p>}
          </section>
        </>}
      </div>}
    </main>
  </div>;
}
