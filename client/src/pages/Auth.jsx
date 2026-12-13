import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../App.jsx';
import { Logo, ErrorBox } from '../components/ui.jsx';

function Frame({ title, children, foot }) {
  return (
    <div className="min-h-full flex flex-col items-center justify-center px-6 py-12">
      <Logo />
      <div className="w-full max-w-sm mt-8 bg-white border border-rule rounded-2xl p-7">
        <h1 className="text-2xl font-bold">{title}</h1>
        {children}
      </div>
      <p className="text-sm text-muted mt-5">{foot}</p>
    </div>
  );
}

export function Login() {
  const { setUser } = useAuth();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const [form, setForm] = useState({ email: '', password: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErr('');
    try {
      const { user } = await api('/api/auth/login', { method: 'POST', body: form });
      setUser(user);
      nav(params.get('next') || '/app');
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Frame title="Log in" foot={<>New here? <Link className="underline" to="/register">Create a hiring desk</Link></>}>
      <form onSubmit={submit} className="mt-5 space-y-4">
        {err && <ErrorBox error={err} />}
        <div><label className="label" htmlFor="email">Work email</label><input id="email" className="field" type="email" autoComplete="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
        <div><label className="label" htmlFor="pw">Password</label><input id="pw" className="field" type="password" autoComplete="current-password" required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></div>
        <button className="btn btn-primary w-full justify-center" disabled={busy}>{busy ? 'Logging in' : 'Log in'}</button>
        <button type="button" className="text-xs text-muted underline w-full" onClick={() => setForm({ email: 'demo@shortlist.app', password: 'ShortlistDemo2026' })}>
          Fill in the demo account
        </button>
      </form>
    </Frame>
  );
}

export function Register() {
  const { setUser } = useAuth();
  const nav = useNavigate();
  const [form, setForm] = useState({ name: '', company_name: '', email: '', password: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErr('');
    try {
      const { user } = await api('/api/auth/register', { method: 'POST', body: form });
      setUser(user);
      nav('/app/settings?welcome=1');
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Frame title="Create your hiring desk" foot={<>Already have one? <Link className="underline" to="/login">Log in</Link></>}>
      <form onSubmit={submit} className="mt-5 space-y-4">
        {err && <ErrorBox error={err} />}
        <div><label className="label" htmlFor="n">Your name</label><input id="n" className="field" required value={form.name} onChange={set('name')} /></div>
        <div><label className="label" htmlFor="c">Company</label><input id="c" className="field" required value={form.company_name} onChange={set('company_name')} /></div>
        <div><label className="label" htmlFor="e">Work email</label><input id="e" className="field" type="email" required value={form.email} onChange={set('email')} /></div>
        <div><label className="label" htmlFor="p">Password</label><input id="p" className="field" type="password" minLength={8} required value={form.password} onChange={set('password')} /><p className="text-xs text-muted mt-1">At least 8 characters</p></div>
        <button className="btn btn-primary w-full justify-center" disabled={busy}>{busy ? 'Creating' : 'Create hiring desk'}</button>
      </form>
    </Frame>
  );
}
