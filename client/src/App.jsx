import { useEffect, useState } from 'react';
import {
  Activity,
  FolderGit2,
  GitBranch,
  LayoutDashboard,
  NotebookPen,
  SearchCode,
  Upload,
} from 'lucide-react';
import api from './services/api';

const navItems = [
  { label: 'Dashboard', icon: LayoutDashboard, active: true },
  { label: 'Repositories', icon: FolderGit2 },
  { label: 'Upload ZIP', icon: Upload },
  { label: 'File Explorer', icon: SearchCode },
  { label: 'Dependency Graph', icon: GitBranch },
  { label: 'Technical Notes', icon: NotebookPen },
];

export default function App() {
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
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      {/* Dark navy sidebar shell */}
      <aside className="hidden w-64 flex-col bg-sidebar text-slate-200 md:flex">
        <div className="flex items-center gap-2.5 border-b border-sidebar-border px-6 py-5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600 font-bold text-white">
            R
          </div>
          <div>
            <p className="text-sm font-semibold leading-none text-white">RepoLens</p>
            <p className="mt-1 text-xs text-slate-400">Code Intelligence</p>
          </div>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-4">
          {navItems.map(({ label, icon: Icon, active }) => (
            <div
              key={label}
              className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                active
                  ? 'bg-brand-600/20 text-white'
                  : 'text-slate-400 hover:bg-sidebar-hover hover:text-slate-200'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{label}</span>
            </div>
          ))}
        </nav>

        <div className="border-t border-sidebar-border p-4 text-xs text-slate-400">
          Milestone 1 — Project Shell
        </div>
      </aside>

      {/* Light main content area */}
      <main className="flex-1 p-6 md:p-10">
        <div className="mx-auto max-w-4xl">
          <header className="mb-8">
            <p className="text-xs font-semibold uppercase tracking-wider text-brand-600">
              Milestone 1 Complete Check
            </p>
            <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-900">
              Welcome to RepoLens
            </h1>
            <p className="mt-2 text-slate-600">
              Workspace scaffolded cleanly with React, Vite, Tailwind CSS, Express, and Mongoose.
              Feature routes and live analytics will be wired starting in Milestone 2.
            </p>
          </header>

          <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-start gap-4">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
                <Activity className="h-5 w-5" />
              </div>
              <div className="flex-1">
                <h2 className="text-base font-semibold text-slate-900">Backend API Health Check</h2>
                <p className="mt-1 text-sm text-slate-600">
                  Verifies React → Vite Proxy → Express <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">/api/health</code>.
                </p>

                <div className="mt-4 flex items-center gap-2">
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
                    Server timestamp: {health.timestamp}
                  </p>
                )}
              </div>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
