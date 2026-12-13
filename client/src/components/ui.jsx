import { createContext, useCallback, useContext, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, AlertCircle, Loader2, Sparkles, User, Inbox } from 'lucide-react';
import { stageLabel } from '../api.js';

export function Logo({ to = '/', light = false }) {
  return (
    <Link to={to} className={`flex items-center gap-2 font-display text-lg font-bold ${light ? 'text-white' : 'text-ink'}`}>
      <svg width="26" height="26" viewBox="0 0 32 32" aria-hidden>
        <rect width="32" height="32" rx="7" fill={light ? '#ffffff' : '#14213D'} />
        <rect x="7" y="17" width="18" height="6" rx="2" fill="#F2C14E" />
        <rect x="7" y="9" width="18" height="3" rx="1.5" fill={light ? '#14213D' : '#ffffff'} />
      </svg>
      Shortlist
    </Link>
  );
}

export function Spinner({ label = 'Loading' }) {
  return (
    <div className="flex items-center gap-2 text-muted py-10 justify-center" role="status">
      <Loader2 className="animate-spin" size={18} /> {label}
    </div>
  );
}

export function ErrorBox({ error, onRetry }) {
  return (
    <div className="rounded-lg border border-stop/30 bg-stop-soft text-stop px-4 py-3 text-sm flex items-center gap-3">
      <AlertCircle size={16} /> <span className="flex-1">{error}</span>
      {onRetry && <button className="underline" onClick={onRetry}>Try again</button>}
    </div>
  );
}

export function Empty({ title, children, icon: Icon = Inbox }) {
  return (
    <div className="border border-dashed border-rule rounded-xl px-6 py-12 text-center bg-white">
      <Icon className="mx-auto text-muted" size={28} />
      <p className="font-display text-lg mt-3">{title}</p>
      <div className="text-muted text-sm mt-1 max-w-md mx-auto">{children}</div>
    </div>
  );
}

export function ActorBadge({ actor }) {
  if (actor === 'claude')
    return <span className="inline-flex items-center gap-1 rounded-full bg-claude-soft text-claude text-xs font-medium px-2 py-0.5"><Sparkles size={12} /> Claude</span>;
  if (actor === 'candidate')
    return <span className="inline-flex items-center gap-1 rounded-full bg-marker-soft text-ink text-xs font-medium px-2 py-0.5"><User size={12} /> Candidate</span>;
  return <span className="inline-flex items-center gap-1 rounded-full bg-paper border border-rule text-ink-soft text-xs font-medium px-2 py-0.5"><User size={12} /> You</span>;
}

export function Score({ value, big = false }) {
  if (value === null || value === undefined)
    return <span className={`text-muted ${big ? 'text-sm' : 'text-xs'}`}>Not reviewed</span>;
  const tone = value >= 75 ? 'marker' : value >= 50 ? '' : 'text-stop';
  return (
    <span className={`font-display font-bold tabular-nums ${big ? 'text-3xl' : 'text-base'}`}>
      <span className={tone}>{value}</span>
      <span className="text-muted font-sans font-normal text-xs">/100</span>
    </span>
  );
}

const STAGE_TONE = {
  applied: 'bg-paper text-ink-soft border-rule',
  screening: 'bg-white text-ink border-rule',
  shortlisted: 'bg-marker-soft text-ink border-marker',
  interview: 'bg-claude-soft text-claude border-claude/30',
  offer: 'bg-go-soft text-go border-go/30',
  hired: 'bg-go text-white border-go',
  rejected: 'bg-stop-soft text-stop border-stop/30',
};
export function StagePill({ stage }) {
  return <span className={`inline-block border rounded-full text-xs font-medium px-2 py-0.5 ${STAGE_TONE[stage]}`}>{stageLabel(stage)}</span>;
}

export function JobStatus({ status }) {
  const t = { open: 'bg-go-soft text-go', draft: 'bg-paper text-muted border border-rule', closed: 'bg-stop-soft text-stop' }[status];
  const l = { open: 'Live', draft: 'Draft', closed: 'Closed' }[status];
  return <span className={`text-xs font-medium rounded-full px-2 py-0.5 ${t}`}>{l}</span>;
}

const ToastCtx = createContext(() => {});
export const useToast = () => useContext(ToastCtx);
export function ToastProvider({ children }) {
  const [items, setItems] = useState([]);
  const push = useCallback((msg, kind = 'ok') => {
    const id = Math.random();
    setItems((x) => [...x, { id, msg, kind }]);
    setTimeout(() => setItems((x) => x.filter((t) => t.id !== id)), 3200);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="fixed bottom-5 right-5 z-50 space-y-2" aria-live="polite">
        {items.map((t) => (
          <div key={t.id} className={`flex items-center gap-2 rounded-lg px-4 py-2.5 shadow-lg text-sm ${t.kind === 'ok' ? 'bg-ink text-white' : 'bg-stop text-white'}`}>
            {t.kind === 'ok' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />} {t.msg}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}
