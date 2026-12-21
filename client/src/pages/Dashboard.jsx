import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import axios from 'axios';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  AlertCircle,
  ArrowRight,
  FileCode2,
  Files,
  FolderGit2,
  GitBranch,
  Loader2,
  ShieldCheck,
} from 'lucide-react';
import AppShell from '../components/layout/AppShell';
import api from '../services/api';
import { fetchRepositories, parseRepositoryError } from '../services/repositoryApi';
import { useAuth } from '../context/AuthContext';

export default function Dashboard() {
  const { user } = useAuth();
  const [health, setHealth] = useState({ status: 'checking', message: 'Checking API...' });
  const [repositories, setRepositories] = useState([]);
  const [loadingRepos, setLoadingRepos] = useState(true);
  const [repoError, setRepoError] = useState('');

  useEffect(() => {
    const controller = new AbortController();

    api
      .get('/health', { signal: controller.signal })
      .then((res) => {
        if (controller.signal.aborted) return;
        setHealth({
          status: 'ok',
          message: res.data?.message || 'Connected',
          timestamp: res.data?.data?.timestamp,
        });
      })
      .catch((err) => {
        if (controller.signal.aborted || axios.isCancel(err) || err?.code === 'ERR_CANCELED') {
          return;
        }
        setHealth({
          status: 'error',
          message: 'Backend unreachable (start server on port 5000)',
        });
      });

    fetchRepositories({ signal: controller.signal })
      .then((res) => {
        if (controller.signal.aborted) return;
        setRepositories(res?.data?.repositories || []);
        setRepoError('');
      })
      .catch((err) => {
        if (controller.signal.aborted || axios.isCancel(err) || err?.code === 'ERR_CANCELED') {
          return;
        }
        setRepoError(parseRepositoryError(err, 'Unable to load repository analytics.').message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingRepos(false);
      });

    return () => controller.abort();
  }, []);

  // Compute live totals strictly from backend repository documents (zero hardcoded values)
  const analytics = useMemo(() => {
    let totalFiles = 0;
    let totalDependencies = 0;
    let supportedFiles = 0;
    let internalDependencies = 0;
    let externalDependencies = 0;
    let unresolvedDependencies = 0;

    for (const repo of repositories) {
      const s = repo.stats || {};
      totalFiles += s.totalFiles || 0;
      totalDependencies += s.totalDependencies || 0;
      supportedFiles += s.supportedFiles || 0;
      internalDependencies += s.internalDependencies || 0;
      externalDependencies += s.externalDependencies || 0;
      unresolvedDependencies += s.unresolvedDependencies || 0;
    }

    const dependencyChartData = [
      { name: 'Internal', count: internalDependencies, color: '#4f46e5' },
      { name: 'External', count: externalDependencies, color: '#d97706' },
      { name: 'Unresolved', count: unresolvedDependencies, color: '#e11d48' },
    ];

    return {
      totalRepositories: repositories.length,
      totalFiles,
      totalDependencies,
      supportedFiles,
      dependencyChartData,
      hasDependencyData: totalDependencies > 0,
    };
  }, [repositories]);

  return (
    <AppShell>
      <div className="mx-auto max-w-6xl space-y-6">
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-brand-600">
              Analytics Overview
            </p>
            <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-900">
              Welcome, {user?.name || 'Developer'}
            </h1>
            <p className="mt-1.5 text-sm text-slate-600">
              Live repository and dependency intelligence calculated from your analyzed projects.
            </p>
          </div>

          <Link
            to="/repositories"
            className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-brand-700"
          >
            <FolderGit2 className="h-4 w-4" />
            Manage Repositories
            <ArrowRight className="h-4 w-4" />
          </Link>
        </header>

        {repoError && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{repoError}</span>
          </div>
        )}

        {/* Real calculated summary cards */}
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <FolderGit2 className="h-4 w-4 text-brand-600" />
            <p className="mt-3 text-3xl font-bold text-slate-900">
              {loadingRepos ? '—' : analytics.totalRepositories}
            </p>
            <p className="mt-1 text-xs font-medium text-slate-500">Total Repositories</p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <Files className="h-4 w-4 text-slate-600" />
            <p className="mt-3 text-3xl font-bold text-slate-900">
              {loadingRepos ? '—' : analytics.totalFiles}
            </p>
            <p className="mt-1 text-xs font-medium text-slate-500">Total Analyzed Files</p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <GitBranch className="h-4 w-4 text-indigo-600" />
            <p className="mt-3 text-3xl font-bold text-indigo-700">
              {loadingRepos ? '—' : analytics.totalDependencies}
            </p>
            <p className="mt-1 text-xs font-medium text-slate-500">Total Dependencies</p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <FileCode2 className="h-4 w-4 text-emerald-600" />
            <p className="mt-3 text-3xl font-bold text-slate-900">
              {loadingRepos ? '—' : analytics.supportedFiles}
            </p>
            <p className="mt-1 text-xs font-medium text-slate-500">Supported JS / TS Files</p>
          </div>
        </section>

        {/* Real Recharts Breakdown + System Cards */}
        <div className="grid gap-5 lg:grid-cols-3">
          <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-2">
            <h2 className="text-base font-semibold text-slate-900">Dependency Breakdown</h2>
            <p className="mt-1 text-xs text-slate-500">
              Aggregated across all repositories belonging to your account.
            </p>

            {loadingRepos ? (
              <div className="flex h-60 items-center justify-center text-slate-500">
                <Loader2 className="h-6 w-6 animate-spin text-brand-600" />
              </div>
            ) : !analytics.hasDependencyData ? (
              <div className="flex h-60 flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/70 px-4 text-center">
                <GitBranch className="h-7 w-7 text-slate-300" />
                <p className="mt-2 text-sm font-medium text-slate-700">No dependency data yet</p>
                <p className="mt-1 text-xs text-slate-500">
                  Upload and analyze a JavaScript or TypeScript repository to visualize real
                  dependency counts here.
                </p>
              </div>
            ) : (
              <div className="mt-4 h-60 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={analytics.dependencyChartData} margin={{ top: 10, right: 16, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#475569' }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#475569' }} />
                    <Tooltip
                      cursor={{ fill: '#f1f5f9' }}
                      contentStyle={{
                        borderRadius: '8px',
                        border: '1px solid #e2e8f0',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="count" radius={[6, 6, 0, 0]} maxBarSize={64}>
                      {analytics.dependencyChartData.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </section>

          <div className="space-y-5">
            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
                  <ShieldCheck className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <h2 className="text-sm font-semibold text-slate-900">Authenticated Account</h2>
                  <p className="mt-1 truncate text-sm text-slate-700">{user?.name}</p>
                  <p className="truncate font-mono text-xs text-slate-500">{user?.email}</p>
                </div>
              </div>
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
                  <Activity className="h-4 w-4" />
                </div>
                <div className="flex-1">
                  <h2 className="text-sm font-semibold text-slate-900">Backend API Health</h2>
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
                    <span className="text-xs font-medium text-slate-800">{health.message}</span>
                  </div>
                  {health.timestamp && (
                    <p className="mt-1 font-mono text-[11px] text-slate-500">
                      {health.timestamp}
                    </p>
                  )}
                </div>
              </div>
            </section>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
