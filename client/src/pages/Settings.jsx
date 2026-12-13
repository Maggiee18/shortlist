import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Copy, Eye, EyeOff, RefreshCw, Sparkles } from 'lucide-react';
import { api } from '../api.js';
import { useAuth } from '../App.jsx';
import { useToast } from '../components/ui.jsx';

const PROMPTS = [
  'Create a job post in Shortlist for a backend engineering intern, remote in India, ₹30k a month. Add three screening questions and a scoring rubric, then publish it.',
  'Review all unreviewed applicants in Shortlist for the Finance Operations Associate role. Score each one and shortlist anyone above 75.',
  'Give me a pipeline report from Shortlist and tell me which role needs attention.',
  'Move everyone below 50 on the Finance role to rejected with a short note.',
  'Add a "nice to have: Zoho Books" line to the Finance Operations Associate post.',
];

export default function Settings() {
  const { user, setUser } = useAuth();
  const toast = useToast();
  const [params] = useSearchParams();
  const [show, setShow] = useState(false);
  const [company, setCompany] = useState({ company_name: user.company_name, company_blurb: user.company_blurb });
  const [saving, setSaving] = useState(false);
  const mcpUrl = `${window.location.origin}/mcp/${user.mcp_token}`;
  const masked = `${window.location.origin}/mcp/${user.mcp_token.slice(0, 6)}${'•'.repeat(18)}`;
  const copy = (t, m = 'Copied') => { navigator.clipboard.writeText(t); toast(m); };

  const rotate = async () => {
    if (!window.confirm('Reset your Claude link? Claude will stop working until you paste the new link into Claude.')) return;
    const { user: u } = await api('/api/me/rotate-token', { method: 'POST' });
    setUser(u);
    toast('New link created. The old one no longer works.');
  };

  const saveCompany = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const { user: u } = await api('/api/me', { method: 'PATCH', body: company });
      setUser(u);
      toast('Company saved');
    } catch (err) {
      toast(err.message, 'err');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-6 md:px-10 py-8">
      {params.get('welcome') && (
        <div className="mb-6 rounded-xl bg-marker-soft border border-marker px-5 py-4 text-sm">
          Your hiring desk is ready. Connect Claude below. It takes about a minute.
        </div>
      )}
      <h1 className="text-3xl font-bold">Connect Claude</h1>
      <p className="text-muted mt-1">Shortlist has no AI inside. It plugs into the Claude you already use, through MCP.</p>

      <section className="mt-6 bg-white border border-rule rounded-xl p-6">
        <h2 className="font-semibold">Your private connection link</h2>
        <p className="text-sm text-muted mt-1">Anyone with this link can act on your hiring desk. Treat it like a password.</p>
        <div className="mt-3 flex gap-2">
          <code className="field font-mono text-xs truncate flex items-center">{show ? mcpUrl : masked}</code>
          <button className="btn btn-ghost" onClick={() => setShow(!show)} aria-label={show ? 'Hide link' : 'Show link'}>{show ? <EyeOff size={15} /> : <Eye size={15} />}</button>
          <button className="btn btn-primary" onClick={() => copy(mcpUrl, 'Link copied')}><Copy size={15} /> Copy</button>
        </div>
        <ol className="mt-6 space-y-3 text-sm list-decimal pl-5 leading-relaxed">
          <li>In Claude (claude.ai or the desktop app), open <b>Settings</b>, then <b>Connectors</b>.</li>
          <li>Choose <b>Add custom connector</b>. Name it <b>Shortlist</b> and paste the link above as the URL. Leave the OAuth fields empty.</li>
          <li>Save. In a new chat, open the tools menu and make sure Shortlist is switched on.</li>
          <li>Ask Claude to do something from the list below. When it asks permission to use a Shortlist tool, allow it.</li>
        </ol>
        <button onClick={rotate} className="mt-5 text-sm text-stop inline-flex items-center gap-1.5 hover:underline"><RefreshCw size={14} /> Reset link (revokes the old one)</button>
      </section>

      <section className="mt-6">
        <h2 className="font-semibold">Things to ask Claude</h2>
        <ul className="mt-3 space-y-2">
          {PROMPTS.map((p) => (
            <li key={p} className="bg-white border border-rule rounded-lg px-4 py-3 text-sm flex gap-3 items-start">
              <Sparkles size={15} className="text-claude mt-0.5 shrink-0" />
              <span className="flex-1">{p}</span>
              <button onClick={() => copy(p)} className="text-muted hover:text-ink" aria-label="Copy prompt"><Copy size={14} /></button>
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-8 bg-white border border-rule rounded-xl p-6">
        <h2 className="font-semibold">Company</h2>
        <form onSubmit={saveCompany} className="mt-4 space-y-4">
          <div><label className="label" htmlFor="cn">Company name</label><input id="cn" className="field" value={company.company_name} onChange={(e) => setCompany({ ...company, company_name: e.target.value })} /></div>
          <div><label className="label" htmlFor="cb">About the company (shown on your careers page)</label><textarea id="cb" className="field min-h-20" value={company.company_blurb} onChange={(e) => setCompany({ ...company, company_blurb: e.target.value })} /></div>
          <div className="flex justify-between items-center">
            <a className="text-sm underline text-muted" href={`/careers/${user.company_slug}`} target="_blank" rel="noreferrer">/careers/{user.company_slug}</a>
            <button className="btn btn-primary" disabled={saving}>{saving ? 'Saving' : 'Save company'}</button>
          </div>
        </form>
      </section>
    </div>
  );
}
