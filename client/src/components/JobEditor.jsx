import { useState } from 'react';
import { marked } from 'marked';
import DOMPurify from 'dompurify';

const toLines = (arr) => (arr || []).join('\n');
const fromLines = (s) => s.split('\n').map((x) => x.trim()).filter(Boolean);

export function renderMarkdown(md) {
  return { __html: DOMPurify.sanitize(marked.parse(md || '')) };
}

export default function JobEditor({ job, onSave, saving, submitLabel = 'Save changes' }) {
  const [f, setF] = useState(() => ({
    title: job?.title || '',
    department: job?.department || '',
    location: job?.location || '',
    employment_type: job?.employment_type || 'Full time',
    salary_range: job?.salary_range || '',
    summary: job?.summary || '',
    description: job?.description || '',
    requirements: toLines(job?.requirements),
    nice_to_have: toLines(job?.nice_to_have),
    screening_questions: toLines(job?.screening_questions),
    scoring_rubric: job?.scoring_rubric || '',
  }));
  const [preview, setPreview] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const submit = (e) => {
    e.preventDefault();
    onSave({
      ...f,
      requirements: fromLines(f.requirements),
      nice_to_have: fromLines(f.nice_to_have),
      screening_questions: fromLines(f.screening_questions),
    });
  };

  return (
    <form onSubmit={submit} className="space-y-5">
      <div className="grid md:grid-cols-2 gap-4">
        <div className="md:col-span-2"><label className="label" htmlFor="t">Title</label><input id="t" className="field" required minLength={2} value={f.title} onChange={set('title')} /></div>
        <div><label className="label" htmlFor="d">Department</label><input id="d" className="field" value={f.department} onChange={set('department')} /></div>
        <div><label className="label" htmlFor="l">Location</label><input id="l" className="field" value={f.location} onChange={set('location')} placeholder="Bengaluru, hybrid" /></div>
        <div>
          <label className="label" htmlFor="et">Type</label>
          <select id="et" className="field" value={f.employment_type} onChange={set('employment_type')}>
            {['Full time', 'Part time', 'Internship', 'Contract', f.employment_type].filter((v, i, a) => v && a.indexOf(v) === i).map((o) => <option key={o}>{o}</option>)}
          </select>
        </div>
        <div><label className="label" htmlFor="s">Pay range</label><input id="s" className="field" value={f.salary_range} onChange={set('salary_range')} placeholder="₹6 to 8 LPA" /></div>
        <div className="md:col-span-2"><label className="label" htmlFor="su">Short pitch</label><input id="su" className="field" value={f.summary} onChange={set('summary')} maxLength={400} /></div>
      </div>

      <div>
        <div className="flex items-center justify-between">
          <label className="label" htmlFor="desc">Description (Markdown)</label>
          <button type="button" className="text-xs underline text-muted" onClick={() => setPreview(!preview)}>{preview ? 'Edit' : 'Preview'}</button>
        </div>
        {preview ? (
          <div className="field prose-job min-h-48" dangerouslySetInnerHTML={renderMarkdown(f.description)} />
        ) : (
          <textarea id="desc" className="field font-mono text-sm min-h-48" value={f.description} onChange={set('description')} />
        )}
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        <div><label className="label" htmlFor="r">Must haves, one per line</label><textarea id="r" className="field min-h-28" value={f.requirements} onChange={set('requirements')} /></div>
        <div><label className="label" htmlFor="n">Nice to haves, one per line</label><textarea id="n" className="field min-h-28" value={f.nice_to_have} onChange={set('nice_to_have')} /></div>
        <div><label className="label" htmlFor="q">Screening questions, one per line</label><textarea id="q" className="field min-h-28" value={f.screening_questions} onChange={set('screening_questions')} /><p className="text-xs text-muted mt-1">Every applicant answers these on the apply form.</p></div>
        <div><label className="label" htmlFor="ru">Scoring rubric (private)</label><textarea id="ru" className="field min-h-28" value={f.scoring_rubric} onChange={set('scoring_rubric')} /><p className="text-xs text-muted mt-1">Claude reads this before reviewing. Candidates never see it.</p></div>
      </div>

      <div className="flex justify-end">
        <button className="btn btn-primary" disabled={saving}>{saving ? 'Saving' : submitLabel}</button>
      </div>
    </form>
  );
}
