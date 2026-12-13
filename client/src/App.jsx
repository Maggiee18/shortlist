import { createContext, useContext, useEffect, useState } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { api } from './api.js';
import { ToastProvider, Spinner } from './components/ui.jsx';
import AppShell from './components/AppShell.jsx';
import Landing from './pages/Landing.jsx';
import { Login, Register } from './pages/Auth.jsx';
import Dashboard from './pages/Dashboard.jsx';
import JobDetail from './pages/JobDetail.jsx';
import NewJob from './pages/NewJob.jsx';
import Candidates from './pages/Candidates.jsx';
import Settings from './pages/Settings.jsx';
import { Careers, PublicJob } from './pages/Careers.jsx';

const AuthCtx = createContext(null);
export const useAuth = () => useContext(AuthCtx);

function Private({ children }) {
  const { user, loading } = useAuth();
  const loc = useLocation();
  if (loading) return <Spinner />;
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(loc.pathname + loc.search)}`} replace />;
  return children;
}

export default function App() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    api('/api/me').then((d) => setUser(d.user)).catch(() => setUser(null)).finally(() => setLoading(false));
  }, []);
  const logout = async () => {
    await api('/api/auth/logout', { method: 'POST' });
    setUser(null);
  };
  return (
    <AuthCtx.Provider value={{ user, setUser, loading, logout }}>
      <ToastProvider>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/careers/:company" element={<Careers />} />
          <Route path="/careers/:company/:job" element={<PublicJob />} />
          <Route path="/app" element={<Private><AppShell /></Private>}>
            <Route index element={<Dashboard />} />
            <Route path="jobs/new" element={<NewJob />} />
            <Route path="jobs/:id" element={<JobDetail />} />
            <Route path="candidates" element={<Candidates />} />
            <Route path="settings" element={<Settings />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </ToastProvider>
    </AuthCtx.Provider>
  );
}
