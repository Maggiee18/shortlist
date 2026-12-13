import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { MapPin, Briefcase, Wallet, CheckCircle2, ArrowLeft } from 'lucide-react';
import { api } from '../api.js';
import { Spinner, ErrorBox } from '../components/ui.jsx';
import { renderMarkdown } from '../components/JobEditor.jsx';

function Shell({ company, children }) {
  return (
    <div className="min-h-full">
      <header className="border-b border-rule bg-white">
        <div className="max-w-3xl mx-auto px-6 py-5 flex items-center justify-between">
          <Link to={`/careers/${company.slug}`} className="font-display text-xl font-bold">{company.name}</Link>
          <span className="text-xs text-muted">Careers</span>
        </div>
      </header>
      <main className="max-w-3xl mx-auto px-6 py-10">{children}</main>
      <footer className="max-w-3xl mx-auto px-6 pb-10 text-xs text-muted">Hiring with <Link to="/" className="underline">Shortlist</Link></footer>
    </div>
  );
}

const Meta = ({ job }) => (
  <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink-soft">
    {job.location && <span className="flex items-center gap-1.5"><MapPin size={14} /> {job.location}</span>}
    {job.employment_type && <span className="flex items-center gap-1.5"><Briefcase size={14} /> {job.employment_type}</span>}
    {job.salary_range && <span className="flex items-center gap-1.5"><Wallet size={14} /> {job.salary_range}</span>}
  </div>
);

export function Careers() {
  const { company } = useParams();
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => { api(`/public/careers/${company}`).then(setData).catch((e) => setErr(e.message)); }, [company]);
  if (err) return <div className="p-10 max-w-xl mx-auto"><ErrorBox error={err} /></div>;
  if (!data) return <Spinner />;
  return (
    <Shell company={data.company}>
      <h1 className="text-4xl font-bold">Work with us</h1>
      {data.company.blurb && <p className="mt-3 text-ink-soft text-lg leading-relaxed">{data.company.blurb}</p>}
      <h2 className="mt-10 text-lg font-semibold">Open roles ({data.jobs.length})</h2>
      <div className="mt-3 divide-y divide-rule border-y border-rule">
        {data.jobs.map((j) => (
          <Link key={j.slug} to={`/careers/${company}/${j.slug}`} className="block py-5 group">
            <div className="font-display text-xl font-semibold group-hover:underline">{j.title}</div>
            {j.summary && <p className="text-sm text-ink-soft mt-1">{j.summary}</p>}
            <div className="mt-2"><Meta job={j} /></div>
          </Link>
        ))}
        {data.jobs.length === 0 && <p className="py-8 text-muted">No open roles right now. Check back soon.</p>}
      </div>
    </Shell>
  );
}

export function PublicJob() {
  const { company, job: slug } = useParams();
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const [form, setForm] = useState({ name: '', email: '', phone: '', location: '', links: '', resume_text: '', answers: [] });
  const [busy, setBusy] = useState(false);
  const [formErr, setFormErr] = useState('');
  const [done, setDone] = useState(false);

  useEffect(() => { api(`/public/careers/${company}/${slug}`).then(setData).catch((e) => setErr(e.message)); }, [company, slug]);
  if (err) return <div className="p-10 max-w-xl mx-auto"><ErrorBox error={err} /></div>;
  if (!data) return <Spinner />;
  const { job } = data;
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setFormErr('');
    try {
      await api(`/public/careers/${company}/${slug}/apply`, { method: 'POST', body: form });
      setDone(true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (e) {
      setFormErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Shell company={data.company}>
      <Link to={`/careers/${company}`} className="text-sm text-muted inline-flex items-center gap-1 hover:text-ink"><ArrowLeft size={14} /> All roles</Link>
      <h1 className="text-4xl font-bold mt-3">{job.title}</h1>
      <div className="mt-3"><Meta job={job} /></div>

      {done ? (
        <div className="mt-8 rounded-xl border border-go/30 bg-go-soft p-6">
          <CheckCircle2 className="text-go" />
          <h2 className="font-display text-xl font-semibold mt-2">Application sent</h2>
          <p className="text-sm mt-1">Thanks, {form.name.split(' ')[0]}. The {data.company.name} team has your application for {job.title} and will reply at {form.email}.</p>
        </div>
      ) : (
        <>
          {job.summary && <p className="mt-6 text-lg text-ink-soft leading-relaxed">{job.summary}</p>}
          <div className="prose-job mt-4" dangerouslySetInnerHTML={renderMarkdown(job.description)} />
          {job.requirements.length > 0 && (<><h2 className="font-semibold text-lg mt-6">What you need</h2><ul className="prose-job list-disc pl-5 mt-2">{job.requirements.map((r) => <li key={r}>{r}</li>)}</ul></>)}
          {job.nice_to_have.length > 0 && (<><h2 className="font-semibold text-lg mt-6">Nice to have</h2><ul className="prose-job list-disc pl-5 mt-2">{job.nice_to_have.map((r) => <li key={r}>{r}</li>)}</ul></>)}

          {job.status !== 'open' ? (
            <p className="mt-10 rounded-xl border border-rule bg-white p-5 text-muted">This role is no longer taking applications.</p>
          ) : (
            <form onSubmit={submit} className="mt-10 bg-white border border-rule rounded-2xl p-6 space-y-4">
              <h2 className="text-xl font-bold">Apply for this role</h2>
              {formErr && <ErrorBox error={formErr} />}
              <div className="grid sm:grid-cols-2 gap-4">
                <div><label className="label" htmlFor="an">Full name</label><input id="an" className="field" required minLength={2} value={form.name} onChange={set('name')} /></div>
                <div><label className="label" htmlFor="ae">Email</label><input id="ae" className="field" type="email" required value={form.email} onChange={set('email')} /></div>
                <div><label className="label" htmlFor="ap">Phone</label><input id="ap" className="field" value={form.phone} onChange={set('phone')} /></div>
                <div><label className="label" htmlFor="al">City</label><input id="al" className="field" value={form.location} onChange={set('location')} /></div>
              </div>
              <div><label className="label" htmlFor="alk">LinkedIn, GitHub or portfolio</label><input id="alk" className="field" value={form.links} onChange={set('links')} /></div>
              <div><label className="label" htmlFor="ar">Resume</label><textarea id="ar" className="field min-h-48 text-sm" required minLength={50} value={form.resume_text} onChange={set('resume_text')} placeholder="Paste your resume text: experience, projects, education, skills" /></div>
              {job.screening_questions.map((q, i) => (
                <div key={q}>
                  <label className="label" htmlFor={`q${i}`}>{q}</label>
                  <textarea id={`q${i}`} className="field min-h-20 text-sm" required value={form.answers[i] || ''} onChange={(e) => { const answers = [...form.answers]; answers[i] = e.target.value; setForm({ ...form, answers }); }} />
                </div>
              ))}
              <button className="btn btn-primary" disabled={busy}>{busy ? 'Sending' : 'Send application'}</button>
            </form>
          )}
        </>
      )}
    </Shell>
  );
}
