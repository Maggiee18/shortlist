import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Sparkles } from 'lucide-react';
import { api, STAGES, timeAgo } from '../api.js';
import { useAuth } from '../App.jsx';
import { Spinner, ErrorBox, Empty, ActorBadge, JobStatus } from '../components/ui.jsx';

const ACTION_TEXT = {
  created_job: 'created a role', updated_job: 'edited a role', job_open: 'published a role', job_closed: 'closed a role',
  job_draft: 'unpublished a role', applied: '', reviewed_applicant: 'reviewed', moved_applicant: 'moved',
  edited_applicant: 'edited', created_account: 'created the workspace', rotated_token: 'reset the Claude link',
};

export function ActivityFeed({ items }) {
  if (!items.length) return <p className="text-sm text-muted py-6">Nothing has happened yet.</p>;
  return (
    <ul className="divide-y divide-rule">
      {items.map((a) => (
        <li key={a.id} className="py-3 flex gap-3 items-start">
          <ActorBadge actor={a.actor} />
          <div className="flex-1 min-w-0 text-sm">
            <span className="text-ink-soft">{ACTION_TEXT[a.action] || a.action}</span>{' '}
            {a.job_id ? <Link to={`/app/jobs/${a.job_id}${a.applicant_id ? `?applicant=${a.applicant_id}` : ''}`} className="text-ink hover:underline">{a.detail}</Link> : <span>{a.detail}</span>}
          </div>
          <time className="text-xs text-muted whitespace-nowrap">{timeAgo(a.created_at)}</time>
        </li>
      ))}
    </ul>
  );
}

export default function Dashboard() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');

  const load = useCallback(async () => {
    try {
      const [r, a] = await Promise.all([api('/api/report'), api('/api/activity')]);
      setData({ report: r.report, activity: a.activity });
      setErr('');
    } catch (e) {
      setErr(e.message);
    }
  }, []);
  useEffect(() => {
    load();
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, [load]);

  if (err && !data) return <div className="p-8"><ErrorBox error={err} onRetry={load} /></div>;
  if (!data) return <Spinner />;

  const { report, activity } = data;
  const total = report.reduce((s, r) => s + r.total, 0);
  const unreviewed = report.reduce((s, r) => s + r.unreviewed, 0);
  const open = report.filter((r) => r.status === 'open').length;
  const byStage = Object.fromEntries(STAGES.map((s) => [s.id, report.reduce((n, r) => n + r.by_stage[s.id], 0)]));
  const maxStage = Math.max(1, ...Object.values(byStage));

  return (
    <div className="max-w-6xl mx-auto px-6 md:px-10 py-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">Hiring at {user.company_name}</h1>
          <p className="text-muted mt-1">Updates live as Claude and candidates work.</p>
        </div>
        <Link to="/app/jobs/new" className="btn btn-ghost"><Plus size={16} /> New role</Link>
      </div>

      <div className="mt-8 grid grid-cols-2 md:grid-cols-4 border border-rule rounded-xl bg-white divide-x divide-rule overflow-hidden">
        {[
          ['Live roles', open],
          ['Applicants', total],
          ['Waiting for review', unreviewed],
          ['In interviews', byStage.interview],
        ].map(([l, v], i) => (
          <div key={l} className={`px-5 py-4 ${i > 1 ? 'border-t md:border-t-0 border-rule' : ''}`}>
            <div className="text-sm text-muted">{l}</div>
            <div className={`font-display text-3xl font-bold mt-1 tabular-nums ${l === 'Waiting for review' && v > 0 ? '' : ''}`}>
              {l === 'Waiting for review' && v > 0 ? <span className="marker">{v}</span> : v}
            </div>
          </div>
        ))}
      </div>

      {report.length === 0 ? (
        <div className="mt-8">
          <Empty title="No roles yet" icon={Sparkles}>
            Connect Claude from <Link className="underline" to="/app/settings">Connect Claude</Link>, then ask it:
            <span className="block mt-3 italic text-ink">"Create a job post in Shortlist for a backend engineering intern, remote in India, and publish it."</span>
          </Empty>
        </div>
      ) : (
        <div className="mt-8 grid lg:grid-cols-[1.5fr_1fr] gap-8">
          <div className="space-y-8">
            <section>
              <h2 className="text-lg font-semibold">Roles</h2>
              <div className="mt-3 border border-rule rounded-xl bg-white overflow-hidden">
                <table className="w-full text-sm">
                  <thead className="text-left text-muted border-b border-rule">
                    <tr><th className="font-medium px-4 py-2.5">Role</th><th className="font-medium px-2">Status</th><th className="font-medium px-2 text-right">Applicants</th><th className="font-medium px-2 text-right">To review</th><th className="font-medium px-4 text-right">Top score</th></tr>
                  </thead>
                  <tbody>
                    {report.map((r) => (
                      <tr key={r.job_id} className="border-b border-rule last:border-0 hover:bg-paper">
                        <td className="px-4 py-3"><Link to={`/app/jobs/${r.job_id}`} className="font-medium hover:underline">{r.title}</Link></td>
                        <td className="px-2"><JobStatus status={r.status} /></td>
                        <td className="px-2 text-right tabular-nums">{r.total}</td>
                        <td className="px-2 text-right tabular-nums">{r.unreviewed || <span className="text-muted">0</span>}</td>
                        <td className="px-4 text-right tabular-nums font-display font-semibold">{r.top_score ?? <span className="text-muted font-sans font-normal">none</span>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
            <section>
              <h2 className="text-lg font-semibold">Pipeline across roles</h2>
              <div className="mt-3 border border-rule rounded-xl bg-white p-5 space-y-2.5">
                {STAGES.map((s) => (
                  <div key={s.id} className="grid grid-cols-[100px_1fr_36px] items-center gap-3 text-sm">
                    <span className="text-ink-soft">{s.label}</span>
                    <div className="h-2.5 bg-paper rounded-full overflow-hidden">
                      <div className={`h-full rounded-full ${s.id === 'rejected' ? 'bg-stop/60' : s.id === 'shortlisted' ? 'bg-marker' : 'bg-ink'}`} style={{ width: `${(byStage[s.id] / maxStage) * 100}%` }} />
                    </div>
                    <span className="text-right tabular-nums">{byStage[s.id]}</span>
                  </div>
                ))}
              </div>
            </section>
          </div>
          <section>
            <h2 className="text-lg font-semibold">What changed</h2>
            <div className="mt-3 border border-rule rounded-xl bg-white px-4">
              <ActivityFeed items={activity.slice(0, 14)} />
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
