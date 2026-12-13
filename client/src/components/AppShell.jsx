import { useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { LayoutDashboard, Users, Plug, LogOut, ExternalLink, Plus, Menu, X } from 'lucide-react';
import { useAuth } from '../App.jsx';
import { api } from '../api.js';
import { Logo, JobStatus } from './ui.jsx';

export default function AppShell() {
  const { user, logout } = useAuth();
  const nav = useNavigate();
  const [jobs, setJobs] = useState([]);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const load = () => api('/api/jobs').then((d) => setJobs(d.jobs)).catch(() => {});
    load();
    const t = setInterval(load, 6000);
    return () => clearInterval(t);
  }, []);

  const link = ({ isActive }) =>
    `flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm ${isActive ? 'bg-white/10 text-white' : 'text-white/70 hover:text-white hover:bg-white/5'}`;

  const sidebar = (
    <div className="flex flex-col h-full bg-ink text-white w-64 p-4">
      <div className="px-2 py-1 flex items-center justify-between">
        <Logo to="/app" light />
        <button className="md:hidden text-white/70" onClick={() => setOpen(false)} aria-label="Close menu"><X size={20} /></button>
      </div>
      <div className="mt-1 px-2 text-xs text-white/50 truncate">{user.company_name}</div>
      <nav className="mt-6 space-y-1" onClick={() => setOpen(false)}>
        <NavLink to="/app" end className={link}><LayoutDashboard size={17} /> Overview</NavLink>
        <NavLink to="/app/candidates" className={link}><Users size={17} /> All candidates</NavLink>
        <NavLink to="/app/settings" className={link}><Plug size={17} /> Connect Claude</NavLink>
      </nav>
      <div className="mt-7 px-3 flex items-center justify-between text-xs text-white/50">
        <span>Roles</span>
        <button onClick={() => nav('/app/jobs/new')} className="hover:text-white" aria-label="New role"><Plus size={15} /></button>
      </div>
      <div className="mt-2 space-y-0.5 overflow-y-auto flex-1" onClick={() => setOpen(false)}>
        {jobs.map((j) => (
          <NavLink key={j.id} to={`/app/jobs/${j.id}`} className={link}>
            <span className="truncate flex-1">{j.title}</span>
            {j.unreviewed_count > 0 && <span className="text-[11px] rounded-full bg-marker text-ink px-1.5 font-semibold">{j.unreviewed_count}</span>}
          </NavLink>
        ))}
        {jobs.length === 0 && <p className="px-3 text-xs text-white/40">No roles yet</p>}
      </div>
      <div className="border-t border-white/10 pt-3 space-y-1">
        <a href={`/careers/${user.company_slug}`} target="_blank" rel="noreferrer" className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-white/70 hover:text-white">
          <ExternalLink size={16} /> Your careers page
        </a>
        <button onClick={async () => { await logout(); nav('/'); }} className="w-full flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-white/70 hover:text-white">
          <LogOut size={16} /> Log out
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex h-full">
      <aside className="hidden md:block shrink-0 h-full">{sidebar}</aside>
      {open && (
        <div className="fixed inset-0 z-40 md:hidden flex">
          {sidebar}
          <div className="flex-1 bg-black/40" onClick={() => setOpen(false)} />
        </div>
      )}
      <main className="flex-1 min-w-0 overflow-y-auto">
        <div className="md:hidden flex items-center justify-between px-4 py-3 border-b border-rule bg-white">
          <Logo to="/app" />
          <button onClick={() => setOpen(true)} aria-label="Open menu"><Menu size={22} /></button>
        </div>
        <Outlet context={{ jobs }} />
      </main>
    </div>
  );
}

export { JobStatus };
