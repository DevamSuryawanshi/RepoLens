import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, ArrowRight, FolderGit2, ShieldCheck } from 'lucide-react';
import AppShell from '../components/layout/AppShell';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';

export default function Dashboard() {
  const { user } = useAuth();
  const [health, setHealth] = useState({ status: 'checking', message: 'Checking API...' });

  useEffect(() => {
    let active = true;
    api
      .get('/health')
      .then((res) => {
        if (!active) return;
        setHealth({
          status: 'ok',
          message: res.data?.message || 'Connected',
          timestamp: res.data?.data?.timestamp,
        });
      })
      .catch(() => {
        if (!active) return;
        setHealth({
          status: 'error',
          message: 'Backend unreachable (start server on port 5000)',
        });
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <AppShell>
      <div className="mx-auto max-w-4xl">
        <header className="mb-8 flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-brand-600">
              Milestone 3 — Repository Management Ready
            </p>
            <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-900">
              Welcome, {user?.name || 'Developer'}
            </h1>
            <p className="mt-2 text-slate-600">
              Your session is protected with JWT authentication. Manage and scan repository ZIP
              archives from the Repositories workspace.
            </p>
          </div>

          <Link
            to="/repositories"
            className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-brand-700"
          >
            <FolderGit2 className="h-4 w-4" />
            Go to Repositories
            <ArrowRight className="h-4 w-4" />
          </Link>
        </header>

        <div className="grid gap-5 md:grid-cols-2">
          <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-start gap-4">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="text-base font-semibold text-slate-900">Authenticated Account</h2>
                <p className="mt-1 truncate text-sm text-slate-700">{user?.name}</p>
                <p className="truncate font-mono text-xs text-slate-500">{user?.email}</p>
              </div>
            </div>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-start gap-4">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
                <Activity className="h-5 w-5" />
              </div>
              <div className="flex-1">
                <h2 className="text-base font-semibold text-slate-900">Backend API Health</h2>
                <div className="mt-2 flex items-center gap-2">
                  <span
                    className={`inline-block h-2.5 w-2.5 rounded-full ${
                      health.status === 'ok'
                        ? 'bg-emerald-500'
                        : health.status === 'error'
                        ? 'bg-rose-500'
                        : 'bg-amber-400'
                    }`}
                  />
                  <span className="text-sm font-medium text-slate-800">{health.message}</span>
                </div>
                {health.timestamp && (
                  <p className="mt-1 font-mono text-xs text-slate-500">
                    Timestamp: {health.timestamp}
                  </p>
                )}
              </div>
            </div>
          </section>
        </div>

        <section className="mt-6 rounded-xl border border-dashed border-slate-300 bg-white/70 p-6 text-sm text-slate-600">
          <h3 className="font-semibold text-slate-800">Coming in upcoming milestones</h3>
          <p className="mt-1">
            AST dependency analysis, interactive file explorer, React Flow dependency graph,
            technical notes, and live MongoDB-calculated analytics will appear here. No placeholder
            metrics are shown.
          </p>
        </section>
      </div>
    </AppShell>
  );
}
