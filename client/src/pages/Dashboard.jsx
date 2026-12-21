import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import axios from 'axios';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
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
  Link2,
  Loader2,
  Network,
  Package,
  ShieldCheck,
  Unlink2,
} from 'lucide-react';
import AppShell from '../components/layout/AppShell';
import api from '../services/api';
import { fetchAnalyticsOverview, parseRepositoryError } from '../services/repositoryApi';
import { useAuth } from '../context/AuthContext';

const FILE_TYPE_COLORS = ['#4f46e5', '#0284c7', '#059669', '#d97706', '#7c3aed', '#e11d48', '#475569'];

export default function Dashboard() {
  const { user } = useAuth();
  const [health, setHealth] = useState({ status: 'checking', message: 'Checking API...' });
  const [analytics, setAnalytics] = useState(null);
  const [loadingAnalytics, setLoadingAnalytics] = useState(true);
  const [analyticsError, setAnalyticsError] = useState('');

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

    fetchAnalyticsOverview({ signal: controller.signal })
      .then((res) => {
        if (controller.signal.aborted) return;
        setAnalytics(res?.data || null);
        setAnalyticsError('');
      })
      .catch((err) => {
        if (controller.signal.aborted || axios.isCancel(err) || err?.code === 'ERR_CANCELED') {
          return;
        }
        setAnalyticsError(parseRepositoryError(err, 'Unable to load analytics overview.').message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingAnalytics(false);
      });

    return () => controller.abort();
  }, []);

  const summary = analytics?.summary || {};
  const fileTypeDistribution = analytics?.fileTypeDistribution || [];
  const mostConnectedFiles = analytics?.mostConnectedFiles || [];
  const repositoryComparison = analytics?.repositoryComparison || [];

  const dependencyBreakdown = [
    { name: 'Internal', count: summary.internalDependencies || 0, color: '#4f46e5' },
    { name: 'External', count: summary.externalDependencies || 0, color: '#d97706' },
    { name: 'Unresolved', count: summary.unresolvedDependencies || 0, color: '#e11d48' },
  ];
  const hasDependencyData =
    dependencyBreakdown[0].count + dependencyBreakdown[1].count + dependencyBreakdown[2].count > 0;

  return (
    <AppShell>
      <div className="mx-auto max-w-7xl space-y-6">
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-brand-600">
              Code Intelligence Overview
            </p>
            <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-900">
              Welcome, {user?.name || 'Developer'}
            </h1>
            <p className="mt-1.5 text-sm text-slate-600">
              Live MongoDB-aggregated metrics across all repositories owned by your account.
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

        {analyticsError && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{analyticsError}</span>
          </div>
        )}

        {/* Primary KPI Row */}
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <FolderGit2 className="h-4 w-4 text-brand-600" />
            <p className="mt-2.5 text-2xl font-bold text-slate-900">
              {loadingAnalytics ? '—' : summary.totalRepositories ?? 0}
            </p>
            <p className="mt-0.5 text-xs text-slate-500">Repositories</p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <Files className="h-4 w-4 text-slate-600" />
            <p className="mt-2.5 text-2xl font-bold text-slate-900">
              {loadingAnalytics ? '—' : summary.totalFiles ?? 0}
            </p>
            <p className="mt-0.5 text-xs text-slate-500">Analyzed Files</p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <FileCode2 className="h-4 w-4 text-emerald-600" />
            <p className="mt-2.5 text-2xl font-bold text-slate-900">
              {loadingAnalytics ? '—' : summary.supportedFiles ?? 0}
            </p>
            <p className="mt-0.5 text-xs text-slate-500">JS / TS Files</p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <Link2 className="h-4 w-4 text-indigo-600" />
            <p className="mt-2.5 text-2xl font-bold text-indigo-700">
              {loadingAnalytics ? '—' : summary.internalDependencies ?? 0}
            </p>
            <p className="mt-0.5 text-xs text-slate-500">Internal Deps</p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <Package className="h-4 w-4 text-amber-600" />
            <p className="mt-2.5 text-2xl font-bold text-amber-700">
              {loadingAnalytics ? '—' : summary.externalDependencies ?? 0}
            </p>
            <p className="mt-0.5 text-xs text-slate-500">External Pkgs</p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <Unlink2 className="h-4 w-4 text-rose-600" />
            <p className="mt-2.5 text-2xl font-bold text-rose-700">
              {loadingAnalytics ? '—' : summary.unresolvedDependencies ?? 0}
            </p>
            <p className="mt-0.5 text-xs text-slate-500">Unresolved</p>
          </div>
        </section>

        {/* Charts Row: Dependency Breakdown & File-Type Distribution */}
        <div className="grid gap-5 lg:grid-cols-2">
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-base font-semibold text-slate-900">Dependency Breakdown</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Internal, external, and unresolved relationships across all analyzed repositories.
            </p>

            {loadingAnalytics ? (
              <div className="flex h-60 items-center justify-center text-slate-500">
                <Loader2 className="h-6 w-6 animate-spin text-brand-600" />
              </div>
            ) : !hasDependencyData ? (
              <div className="mt-4 flex h-56 flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/70 px-4 text-center">
                <GitBranch className="h-7 w-7 text-slate-300" />
                <p className="mt-2 text-sm font-medium text-slate-700">No dependency data yet</p>
                <p className="mt-1 text-xs text-slate-500">
                  Upload a JS/TS repository to see dependency counts.
                </p>
              </div>
            ) : (
              <div className="mt-4 h-60 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={dependencyBreakdown} margin={{ top: 10, right: 16, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#475569' }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#475569' }} />
                    <Tooltip
                      cursor={{ fill: '#f1f5f9' }}
                      contentStyle={{ borderRadius: '8px', border: '1px solid #e2e8f0', fontSize: '12px' }}
                    />
                    <Bar dataKey="count" radius={[6, 6, 0, 0]} maxBarSize={64}>
                      {dependencyBreakdown.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-base font-semibold text-slate-900">File-Type Distribution</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Top file extensions aggregated across all your repositories.
            </p>

            {loadingAnalytics ? (
              <div className="flex h-60 items-center justify-center text-slate-500">
                <Loader2 className="h-6 w-6 animate-spin text-brand-600" />
              </div>
            ) : fileTypeDistribution.length === 0 ? (
              <div className="mt-4 flex h-56 flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/70 px-4 text-center">
                <Files className="h-7 w-7 text-slate-300" />
                <p className="mt-2 text-sm font-medium text-slate-700">No analyzed files yet</p>
                <p className="mt-1 text-xs text-slate-500">
                  Extension counts will appear after your first repository scan.
                </p>
              </div>
            ) : (
              <div className="mt-4 h-60 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={fileTypeDistribution} margin={{ top: 10, right: 16, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="extension" tick={{ fontSize: 11, fill: '#475569' }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#475569' }} />
                    <Tooltip
                      cursor={{ fill: '#f1f5f9' }}
                      contentStyle={{ borderRadius: '8px', border: '1px solid #e2e8f0', fontSize: '12px' }}
                    />
                    <Bar dataKey="count" radius={[6, 6, 0, 0]} maxBarSize={48}>
                      {fileTypeDistribution.map((entry, idx) => (
                        <Cell
                          key={entry.extension}
                          fill={FILE_TYPE_COLORS[idx % FILE_TYPE_COLORS.length]}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </section>
        </div>

        {/* Most Connected Files Table */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-2">
            <Network className="h-4 w-4 text-brand-600" />
            <h2 className="text-base font-semibold text-slate-900">Most Connected Modules</h2>
          </div>
          <p className="mt-0.5 text-xs text-slate-500">
            Ranked by actual internal incoming + outgoing dependency relationships.
          </p>

          {loadingAnalytics ? (
            <div className="flex h-36 items-center justify-center text-slate-500">
              <Loader2 className="h-6 w-6 animate-spin text-brand-600" />
            </div>
          ) : mostConnectedFiles.length === 0 ? (
            <div className="mt-4 rounded-lg border border-dashed border-slate-200 bg-slate-50/70 px-4 py-10 text-center text-sm text-slate-500">
              No internal file-to-file connections detected yet.
            </div>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[600px] text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    <th className="py-2.5 pr-4">File</th>
                    <th className="py-2.5 pr-4">Repository</th>
                    <th className="py-2.5 pr-4 text-right">Incoming</th>
                    <th className="py-2.5 pr-4 text-right">Outgoing</th>
                    <th className="py-2.5 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {mostConnectedFiles.map((item) => (
                    <tr key={item.fileId} className="hover:bg-slate-50/70">
                      <td className="py-2.5 pr-4">
                        <Link
                          to={`/repositories/${item.repositoryId}/explorer`}
                          className="font-mono text-xs font-medium text-brand-700 hover:underline"
                        >
                          {item.path}
                        </Link>
                      </td>
                      <td className="py-2.5 pr-4 text-xs text-slate-600">{item.repositoryName}</td>
                      <td className="py-2.5 pr-4 text-right font-mono text-xs text-slate-700">
                        {item.incomingCount}
                      </td>
                      <td className="py-2.5 pr-4 text-right font-mono text-xs text-slate-700">
                        {item.outgoingCount}
                      </td>
                      <td className="py-2.5 text-right font-mono text-xs font-semibold text-slate-900">
                        {item.totalConnections}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Repository Comparison + Account & API Health */}
        <div className="grid gap-5 lg:grid-cols-3">
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2">
            <h2 className="text-base font-semibold text-slate-900">Repository Comparison</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Files and total dependencies across your most recent repositories (up to 10).
            </p>

            {loadingAnalytics ? (
              <div className="flex h-60 items-center justify-center text-slate-500">
                <Loader2 className="h-6 w-6 animate-spin text-brand-600" />
              </div>
            ) : repositoryComparison.length === 0 ? (
              <div className="mt-4 flex h-56 items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/70 px-4 text-center text-sm text-slate-500">
                Upload repositories to compare file counts and dependency sizes.
              </div>
            ) : (
              <div className="mt-4 h-60 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={repositoryComparison} margin={{ top: 10, right: 16, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis
                      dataKey="name"
                      tick={{ fontSize: 11, fill: '#475569' }}
                      tickFormatter={(v) => (String(v).length > 14 ? `${String(v).slice(0, 12)}…` : v)}
                    />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#475569' }} />
                    <Tooltip
                      cursor={{ fill: '#f1f5f9' }}
                      contentStyle={{ borderRadius: '8px', border: '1px solid #e2e8f0', fontSize: '12px' }}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Bar dataKey="totalFiles" name="Files" fill="#0f172a" radius={[4, 4, 0, 0]} maxBarSize={36} />
                    <Bar dataKey="supportedFiles" name="JS / TS" fill="#059669" radius={[4, 4, 0, 0]} maxBarSize={36} />
                    <Bar dataKey="totalDependencies" name="Dependencies" fill="#4f46e5" radius={[4, 4, 0, 0]} maxBarSize={36} />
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
