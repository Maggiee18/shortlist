import { useEffect, useState } from 'react';
import { X, Mail, Phone, MapPin, Link2 } from 'lucide-react';
import { api, STAGES, timeAgo } from '../api.js';
import { ActorBadge, Score, StagePill, useToast, Spinner } from './ui.jsx';

export default function ApplicantDrawer({ id, onClose, onChanged }) {
  const toast = useToast();
  const [a, setA] = useState(null);
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let alive = true;
    setA(null);
    api(`/api/applicants/${id}`).then(({ applicant }) => {
      if (!alive) return;
      setA(applicant);
      setForm({ stage: applicant.stage, score: applicant.score ?? '', review_summary: applicant.review_summary, notes: applicant.notes });
    }).catch((e) => toast(e.message, 'err'));
    return () => { alive = false; };
  }, [id, toast]);

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const dirty = a && form && (form.stage !== a.stage || String(form.score) !== String(a.score ?? '') || form.notes !== a.notes || form.review_summary !== a.review_summary);

  const save = async () => {
    setSaving(true);
    try {
      const body = { stage: form.stage, notes: form.notes, review_summary: form.review_summary, score: form.score === '' ? null : Number(form.score) };
      const { applicant } = await api(`/api/applicants/${id}`, { method: 'PATCH', body });
      setA(applicant);
      toast('Changes saved');
      onChanged?.();
    } catch (e) {
      toast(e.message, 'err');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex justify-end" role="dialog" aria-modal="true" aria-label="Applicant">
      <div className="absolute inset-0 bg-ink/30" onClick={onClose} />
      <div className="relative w-full max-w-xl h-full bg-paper overflow-y-auto shadow-2xl">
        {!a || !form ? <Spinner /> : (
          <>
            <div className="sticky top-0 bg-white border-b border-rule px-6 py-4 flex items-start gap-3 z-10">
              <div className="flex-1 min-w-0">
                <h2 className="text-xl font-bold truncate">{a.name}</h2>
                <div className="text-sm text-muted">{a.job_title} · applied {timeAgo(a.created_at)}</div>
              </div>
              <StagePill stage={a.stage} />
              <button onClick={onClose} aria-label="Close" className="text-muted hover:text-ink"><X size={20} /></button>
            </div>

            <div className="px-6 py-5 space-y-6">
              <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-ink-soft">
                <a href={`mailto:${a.email}`} className="flex items-center gap-1.5 hover:underline"><Mail size={14} /> {a.email}</a>
                {a.phone && <span className="flex items-center gap-1.5"><Phone size={14} /> {a.phone}</span>}
                {a.location && <span className="flex items-center gap-1.5"><MapPin size={14} /> {a.location}</span>}
                {a.links && <span className="flex items-center gap-1.5"><Link2 size={14} /> {a.links}</span>}
              </div>

              <section className="bg-white border border-rule rounded-xl p-5">
                <div className="flex items-center justify-between">
                  <h3 className="font-semibold">Review</h3>
                  {a.reviewed_by && <span className="flex items-center gap-2 text-xs text-muted"><ActorBadge actor={a.reviewed_by} /> {timeAgo(a.reviewed_at)}</span>}
                </div>
                {a.reviewed_at ? (
                  <>
                    <div className="mt-3 flex items-start gap-5">
                      <Score value={a.score} big />
                      <p className="text-sm leading-relaxed flex-1">{a.review_summary}</p>
                    </div>
                    <div className="mt-4 grid sm:grid-cols-2 gap-4 text-sm">
                      <div>
                        <div className="text-go font-medium">Strengths</div>
                        <ul className="mt-1 space-y-1 list-disc pl-4">{a.strengths.map((s) => <li key={s}>{s}</li>)}{!a.strengths.length && <li className="list-none text-muted -ml-4">None noted</li>}</ul>
                      </div>
                      <div>
                        <div className="text-stop font-medium">Concerns</div>
                        <ul className="mt-1 space-y-1 list-disc pl-4">{a.concerns.map((s) => <li key={s}>{s}</li>)}{!a.concerns.length && <li className="list-none text-muted -ml-4">None noted</li>}</ul>
                      </div>
                    </div>
                  </>
                ) : (
                  <p className="text-sm text-muted mt-2">Not reviewed yet. Ask Claude: "Review the new applicants for {a.job_title} in Shortlist."</p>
                )}
              </section>

              <section className="bg-white border border-rule rounded-xl p-5 space-y-4">
                <h3 className="font-semibold">Your decision</h3>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="label" htmlFor="stage">Stage</label>
                    <select id="stage" className="field" value={form.stage} onChange={(e) => setForm({ ...form, stage: e.target.value })}>
                      {STAGES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="label" htmlFor="score">Score (override)</label>
                    <input id="score" className="field" type="number" min={0} max={100} value={form.score} onChange={(e) => setForm({ ...form, score: e.target.value })} />
                  </div>
                </div>
                <div>
                  <label className="label" htmlFor="sum">Summary</label>
                  <textarea id="sum" className="field min-h-20 text-sm" value={form.review_summary} onChange={(e) => setForm({ ...form, review_summary: e.target.value })} />
                </div>
                <div>
                  <label className="label" htmlFor="notes">Team notes</label>
                  <textarea id="notes" className="field min-h-24 text-sm" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Interview feedback, references, next steps" />
                </div>
                <div className="flex justify-end">
                  <button className="btn btn-primary" onClick={save} disabled={!dirty || saving}>{saving ? 'Saving' : 'Save changes'}</button>
                </div>
              </section>

              {a.screening_answers.length > 0 && (
                <section>
                  <h3 className="font-semibold">Screening answers</h3>
                  <dl className="mt-2 space-y-3">
                    {a.screening_answers.map((qa) => (
                      <div key={qa.question} className="bg-white border border-rule rounded-lg p-4 text-sm">
                        <dt className="text-muted">{qa.question}</dt>
                        <dd className="mt-1 leading-relaxed">{qa.answer || <span className="text-muted">No answer</span>}</dd>
                      </div>
                    ))}
                  </dl>
                </section>
              )}

              <section>
                <h3 className="font-semibold">Resume</h3>
                <pre className="mt-2 bg-white border border-rule rounded-lg p-4 text-sm whitespace-pre-wrap font-sans leading-relaxed">{a.resume_text}</pre>
              </section>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
