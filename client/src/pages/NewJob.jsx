import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import JobEditor from '../components/JobEditor.jsx';
import { useToast, ErrorBox } from '../components/ui.jsx';

export default function NewJob() {
  const nav = useNavigate();
  const toast = useToast();
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');
  const save = async (body) => {
    setSaving(true);
    setErr('');
    try {
      const { job } = await api('/api/jobs', { method: 'POST', body: { ...body, status: 'draft' } });
      toast('Draft saved');
      nav(`/app/jobs/${job.id}?tab=post`);
    } catch (e) {
      setErr(e.message);
    } finally {
      setSaving(false);
    }
  };
  return (
    <div className="max-w-4xl mx-auto px-6 md:px-10 py-8">
      <h1 className="text-3xl font-bold">New role</h1>
      <p className="text-muted mt-1">Write it here, or ask Claude: "Create a job post in Shortlist for…" and it will appear in your sidebar.</p>
      {err && <div className="mt-4"><ErrorBox error={err} /></div>}
      <div className="mt-6 bg-white border border-rule rounded-xl p-6">
        <JobEditor onSave={save} saving={saving} submitLabel="Save draft" />
      </div>
    </div>
  );
}
