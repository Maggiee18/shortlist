import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ExternalLink, Copy, Trash2, Sparkles } from 'lucide-react';
import { api, STAGES } from '../api.js';
import { useAuth } from '../App.jsx';
import { Spinner, ErrorBox, JobStatus, Score, useToast } from '../components/ui.jsx';
import ApplicantDrawer from '../components/ApplicantDrawer.jsx';
import JobEditor from '../components/JobEditor.jsx';
import { ActivityFeed } from './Dashboard.jsx';

function Card({ a, onOpen, onDragStart, flash }) {
  return (
    <button
      draggable
      onDragStart={(e) => onDragStart(e, a)}
      onClick={() => onOpen(a.id)}
      className={`w-full text-left bg-white border border-rule rounded-lg p-3 hover:border-ink-soft cursor-grab active:cursor-grabbing ${flash ? 'just-changed' : ''}`}
    >
      <div className="flex items-start gap-2">
        <span className="font-medium text-sm flex-1 leading-snug">{a.name}</span>
        <Score value={a.score} />
      </div>
      {a.review_summary ? (
        <p className="text-xs text-ink-soft mt-1.5 line-clamp-2 leading-relaxed">{a.review_summary}</p>
      ) : (
        <p className="text-xs text-muted mt-1.5">{a.location || a.email}</p>
      )}
      {a.reviewed_by === 'claude' && <span className="mt-2 inline-flex items-center gap-1 text-[11px] text-claude"><Sparkles size={11} /> Reviewed by Claude</span>}
    </button>
  );
}

function Pipeline({ applicants, onOpen, onMove, flashIds }) {
  const [over, setOver] = useState(null);
  const dragStart = (e, a) => {
    e.dataTransfer.setData('text/plain', String(a.id));
    e.dataTransfer.effectAllowed = 'move';
  };
  return (
    <div className="flex gap-3 overflow-x-auto pb-4">
      {STAGES.map((s) => {
        const list = applicants.filter((a) => a.stage === s.id);
        return (
          <div
            key={s.id}
            onDragOver={(e) => { e.preventDefault(); setOver(s.id); }}
            onDragLeave={() => setOver(null)}
            onDrop={(e) => { e.preventDefault(); setOver(null); onMove(Number(e.dataTransfer.getData('text/plain')), s.id); }}
            className={`w-60 shrink-0 rounded-xl p-2 ${over === s.id ? 'bg-claude-soft' : 'bg-[#f0f1ee]'}`}
          >
            <div className="px-1.5 py-1 flex items-center justify-between text-sm">
              <span className={`font-medium ${s.id === 'shortlisted' ? 'marker' : ''}`}>{s.label}</span>
              <span className="text-muted tabular-nums">{list.length}</span>
            </div>
            <div className="mt-1 space-y-2 min-h-16">
              {list.map((a) => <Card key={a.id} a={a} onOpen={onOpen} onDragStart={dragStart} flash={flashIds.has(a.id)} />)}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default function JobDetail() {
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') || 'pipeline';
  const openId = params.get('applicant');
  const { user } = useAuth();
  const toast = useToast();
  const nav = useNavigate();
  const [job, setJob] = useState(null);
  const [apps, setApps] = useState(null);
  const [activity, setActivity] = useState([]);
  const [err, setErr] = useState('');
  const [saving, setSaving] = useState(false);
  const [flashIds, setFlashIds] = useState(new Set());
  const prev = useRef(null);

  const load = useCallback(async () => {
    try {
      const [j, a, act] = await Promise.all([api(`/api/jobs/${id}`), api(`/api/applicants?job_id=${id}`), api(`/api/activity?job_id=${id}`)]);
      // Highlight cards that Claude or a teammate changed since the last poll
      if (prev.current) {
        const changed = new Set(a.applicants.filter((x) => prev.current.get(x.id) !== x.updated_at).map((x) => x.id));
        if (changed.size) setFlashIds(changed);
      }
      prev.current = new Map(a.applicants.map((x) => [x.id, x.updated_at]));
      setJob((old) => (old && old.updated_at === j.job.updated_at ? { ...old, ...j.job } : j.job));
      setApps(a.applicants);
      setActivity(act.activity);
      setErr('');
    } catch (e) {
      setErr(e.message);
    }
  }, [id]);

  useEffect(() => {
    prev.current = null;
    setJob(null);
    setApps(null);
    load();
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, [load]);

  const setTab = (t) => { params.set('tab', t); params.delete('applicant'); setParams(params); };
  const openApplicant = (aid) => { params.set('applicant', aid); setParams(params); };
  const closeApplicant = useCallback(() => { params.delete('applicant'); setParams(params); }, [params, setParams]);

  const move = async (aid, stage) => {
    const a = apps.find((x) => x.id === aid);
    if (!a || a.stage === stage) return;
    setApps(apps.map((x) => (x.id === aid ? { ...x, stage } : x)));
    try {
      await api(`/api/applicants/${aid}`, { method: 'PATCH', body: { stage } });
      toast(`${a.name} moved to ${STAGES.find((s) => s.id === stage).label}`);
      load();
    } catch (e) {
      toast(e.message, 'err');
      load();
    }
  };

  const setStatus = async (status) => {
    try {
      const { job: j } = await api(`/api/jobs/${id}`, { method: 'PATCH', body: { status } });
      setJob(j);
      toast(status === 'open' ? 'Published' : status === 'closed' ? 'Closed' : 'Moved to draft');
    } catch (e) {
      toast(e.message, 'err');
    }
  };

  const saveJob = async (body) => {
    setSaving(true);
    try {
      const { job: j } = await api(`/api/jobs/${id}`, { method: 'PATCH', body });
      setJob(j);
      toast('Changes saved');
    } catch (e) {
      toast(e.message, 'err');
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!window.confirm(`Delete "${job.title}" and all its applicants? This cannot be undone.`)) return;
    await api(`/api/jobs/${id}`, { method: 'DELETE' });
    toast('Role deleted');
    nav('/app');
  };

  if (err && !job) return <div className="p-8"><ErrorBox error={err} onRetry={load} /></div>;
  if (!job || !apps) return <Spinner />;
  const publicUrl = `${window.location.origin}/careers/${user.company_slug}/${job.slug}`;

  return (
    <div className="px-6 md:px-10 py-8">
      <div className="flex flex-wrap items-start gap-4 justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-sm text-muted">
            <JobStatus status={job.status} />
            <span>{[job.department, job.location, job.employment_type].filter(Boolean).join(' · ')}</span>
            {job.created_by === 'claude' && <span className="inline-flex items-center gap-1 text-claude"><Sparkles size={13} /> Written by Claude</span>}
          </div>
          <h1 className="text-3xl font-bold mt-1">{job.title}</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          {job.status !== 'draft' && (
            <>
              <a href={publicUrl} target="_blank" rel="noreferrer" className="btn btn-ghost"><ExternalLink size={15} /> Live page</a>
              <button className="btn btn-ghost" onClick={() => { navigator.clipboard.writeText(publicUrl); toast('Link copied'); }}><Copy size={15} /> Copy link</button>
            </>
          )}
          {job.status === 'open' ? (
            <button className="btn btn-ghost" onClick={() => setStatus('closed')}>Close applications</button>
          ) : (
            <button className="btn btn-primary" onClick={() => setStatus('open')}>Publish</button>
          )}
        </div>
      </div>

      <div className="mt-6 border-b border-rule flex gap-6 text-sm" role="tablist">
        {[['pipeline', `Pipeline (${apps.length})`], ['post', 'Job post'], ['activity', 'History']].map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`pb-2.5 -mb-px border-b-2 ${tab === k ? 'border-ink font-medium' : 'border-transparent text-muted hover:text-ink'}`}>{l}</button>
        ))}
      </div>

      <div className="mt-6">
        {tab === 'pipeline' && (
          apps.length === 0 ? (
            <div className="border border-dashed border-rule rounded-xl p-10 text-center bg-white">
              <p className="font-display text-lg">No applicants yet</p>
              <p className="text-sm text-muted mt-1">
                {job.status === 'open' ? <>Share the <a className="underline" href={publicUrl} target="_blank" rel="noreferrer">live page</a>. New applications show up here within seconds.</> : 'Publish this role to start taking applications.'}
              </p>
            </div>
          ) : (
            <>
              <p className="text-sm text-muted mb-3">Drag a card to change its stage, or open it to edit the review.</p>
              <Pipeline applicants={apps} onOpen={openApplicant} onMove={move} flashIds={flashIds} />
            </>
          )
        )}

        {tab === 'post' && (
          <div className="max-w-4xl">
            <div className="bg-white border border-rule rounded-xl p-6">
              <JobEditor key={job.updated_at} job={job} onSave={saveJob} saving={saving} />
            </div>
            <div className="mt-6 flex items-center justify-between text-sm">
              <span className="text-muted">Status changes: {job.status === 'draft' ? 'hidden from candidates' : job.status === 'open' ? 'live and accepting applications' : 'visible, not accepting applications'}.</span>
              <div className="flex gap-2">
                {job.status !== 'draft' && <button className="btn btn-ghost" onClick={() => setStatus('draft')}>Unpublish</button>}
                <button className="btn btn-ghost text-stop" onClick={remove}><Trash2 size={15} /> Delete role</button>
              </div>
            </div>
          </div>
        )}

        {tab === 'activity' && (
          <div className="max-w-3xl bg-white border border-rule rounded-xl px-5"><ActivityFeed items={activity} /></div>
        )}
      </div>

      {openId && <ApplicantDrawer id={Number(openId)} onClose={closeApplicant} onChanged={load} />}
    </div>
  );
}
