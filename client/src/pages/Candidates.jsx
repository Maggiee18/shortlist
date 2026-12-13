import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search } from 'lucide-react';
import { api, STAGES, timeAgo } from '../api.js';
import { Spinner, ErrorBox, Empty, Score, StagePill, ActorBadge } from '../components/ui.jsx';

export default function Candidates() {
  const [rows, setRows] = useState(null);
  const [err, setErr] = useState('');
  const [query, setQuery] = useState('');
  const [stage, setStage] = useState('');
  const [reviewed, setReviewed] = useState('');

  useEffect(() => {
    const load = () => api('/api/applicants').then((d) => { setRows(d.applicants); setErr(''); }).catch((e) => setErr(e.message));
    load();
    const t = setInterval(load, 6000);
    return () => clearInterval(t);
  }, []);

  const filtered = useMemo(() => {
    if (!rows) return [];
    const s = query.trim().toLowerCase();
    return rows.filter((r) =>
      (!s || [r.name, r.email, r.job_title, r.resume_text, r.location].join(' ').toLowerCase().includes(s)) &&
      (!stage || r.stage === stage) &&
      (!reviewed || (reviewed === 'yes' ? r.reviewed_at : !r.reviewed_at)));
  }, [rows, query, stage, reviewed]);

  if (err && !rows) return <div className="p-8"><ErrorBox error={err} /></div>;
  if (!rows) return <Spinner />;

  return (
    <div className="max-w-6xl mx-auto px-6 md:px-10 py-8">
      <h1 className="text-3xl font-bold">All candidates</h1>
      <p className="text-muted mt-1">Every applicant across every role. Search looks inside resumes too.</p>

      <div className="mt-6 flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-60">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input className="field pl-9" placeholder="Search names, skills, roles" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search candidates" />
        </div>
        <select className="field w-auto" value={stage} onChange={(e) => setStage(e.target.value)} aria-label="Stage">
          <option value="">Any stage</option>
          {STAGES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
        </select>
        <select className="field w-auto" value={reviewed} onChange={(e) => setReviewed(e.target.value)} aria-label="Review status">
          <option value="">Reviewed or not</option>
          <option value="yes">Reviewed</option>
          <option value="no">Waiting for review</option>
        </select>
      </div>

      <div className="mt-5">
        {rows.length === 0 ? (
          <Empty title="No applicants yet">Publish a role and share its live page. Applications appear here as they come in.</Empty>
        ) : filtered.length === 0 ? (
          <Empty title="No one matches these filters">Try a different search or clear the filters.</Empty>
        ) : (
          <div className="border border-rule rounded-xl bg-white overflow-x-auto">
            <table className="w-full text-sm min-w-[720px]">
              <thead className="text-left text-muted border-b border-rule">
                <tr><th className="font-medium px-4 py-2.5">Candidate</th><th className="font-medium px-2">Role</th><th className="font-medium px-2">Stage</th><th className="font-medium px-2">Reviewed by</th><th className="font-medium px-2">Applied</th><th className="font-medium px-4 text-right">Score</th></tr>
              </thead>
              <tbody>
                {filtered.map((r) => (
                  <tr key={r.id} className="border-b border-rule last:border-0 hover:bg-paper">
                    <td className="px-4 py-3">
                      <Link to={`/app/jobs/${r.job_id}?applicant=${r.id}`} className="font-medium hover:underline">{r.name}</Link>
                      <div className="text-xs text-muted">{r.email}</div>
                    </td>
                    <td className="px-2">{r.job_title}</td>
                    <td className="px-2"><StagePill stage={r.stage} /></td>
                    <td className="px-2">{r.reviewed_by ? <ActorBadge actor={r.reviewed_by} /> : <span className="text-muted">Waiting</span>}</td>
                    <td className="px-2 text-muted">{timeAgo(r.created_at)}</td>
                    <td className="px-4 text-right"><Score value={r.score} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
