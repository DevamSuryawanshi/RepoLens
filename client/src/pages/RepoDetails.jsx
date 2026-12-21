import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import axios from 'axios';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  CircleDashed,
  FileCode2,
  Files,
  Folder,
  FolderTree,
  GitBranch,
  HardDrive,
  Info,
  Link2,
  Loader2,
  NotebookPen,
  Package,
  ShieldAlert,
  Trash2,
  Unlink2,
} from 'lucide-react';
import AppShell from '../components/layout/AppShell';
import RepoStatusBadge from '../components/repositories/RepoStatusBadge';
import {
  deleteRepositoryById,
  fetchRepositoryById,
  parseRepositoryError,
} from '../services/repositoryApi';
import { formatBytes, formatDate } from '../utils/formatBytes';

export default function RepoDetails() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [repository, setRepository] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setNotFound(false);
    setError('');

    fetchRepositoryById(id, { signal: controller.signal })
      .then((res) => {
        if (controller.signal.aborted) return;
        setRepository(res?.data?.repository || null);
      })
      .catch((err) => {
        if (controller.signal.aborted || axios.isCancel(err) || err?.code === 'ERR_CANCELED') {
          return;
        }
        if (err?.response?.status === 404 || err?.response?.status === 400) {
          setNotFound(true);
        } else {
          setError(parseRepositoryError(err, 'Failed to load repository details.').message);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [id]);

  const handleDelete = async () => {
    setDeleting(true);
    setError('');
    try {
      await deleteRepositoryById(id);
      navigate('/repositories', { replace: true });
    } catch (err) {
      setError(parseRepositoryError(err, 'Failed to delete repository.').message);
      setDeleting(false);
    }
  };

  const stats = repository?.stats || {};

  return (
    <AppShell>
      <div className="mx-auto max-w-6xl space-y-6">
        <Link
          to="/repositories"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 transition-colors hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Repositories
        </Link>

        {loading ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white py-20 text-slate-500">
            <Loader2 className="h-7 w-7 animate-spin text-brand-600" />
            <p className="mt-3 text-sm font-medium">Loading repository details...</p>
          </div>
        ) : notFound ? (
          <div className="rounded-xl border border-slate-200 bg-white p-10 text-center shadow-sm">
            <AlertCircle className="mx-auto h-9 w-9 text-slate-400" />
            <h1 className="mt-3 text-xl font-bold text-slate-900">Repository not found</h1>
            <p className="mt-1.5 text-sm text-slate-600">
              This repository may have been deleted, the link may be invalid, or you may not have
              access to it.
            </p>
            <Link
              to="/repositories"
              className="mt-5 inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
            >
              Return to Repositories
            </Link>
          </div>
        ) : error && !repository ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        ) : (
          repository && (
            <>
              <header className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-3">
                      <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                        {repository.name}
                      </h1>
                      <RepoStatusBadge status={repository.status} />
                    </div>
                    <p className="mt-2 text-sm text-slate-600">
                      {repository.description || 'No description provided.'}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-500">
                      <span>
                        Archive:{' '}
                        <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-slate-700">
                          {repository.originalFileName}
                        </code>
                      </span>
                      <span>Archive size: {formatBytes(repository.archiveSizeBytes)}</span>
                      <span>Uploaded: {formatDate(repository.createdAt)}</span>
                      {repository.analyzedAt && (
                        <span>Analyzed: {formatDate(repository.analyzedAt)}</span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      to={`/repositories/${repository._id}/explorer`}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50"
                    >
                      <FolderTree className="h-3.5 w-3.5" />
                      Repository Explorer
                    </Link>
                    <Link
                      to={`/repositories/${repository._id}/notes`}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50"
                    >
                      <NotebookPen className="h-3.5 w-3.5" />
                      Technical Notes
                    </Link>
                    <Link
                      to={`/repositories/${repository._id}/graph`}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-brand-700"
                    >
                      <GitBranch className="h-3.5 w-3.5" />
                      Dependency Graph
                    </Link>

                    {confirmDelete ? (
                      <>
                        <button
                          type="button"
                          disabled={deleting}
                          onClick={() => setConfirmDelete(false)}
                          className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={deleting}
                          onClick={handleDelete}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
                        >
                          {deleting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                          Confirm Delete
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(true)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-100"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete
                      </button>
                    )}
                  </div>
                </div>

                {error && (
                  <div
                    role="alert"
                    className="mt-4 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}
              </header>

              {/* Structure Statistics */}
              <section>
                <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-slate-500">
                  Structure Statistics
                </h2>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
                  <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                    <Files className="h-4 w-4 text-slate-500" />
                    <p className="mt-2 text-2xl font-bold text-slate-900">
                      {stats.totalFiles ?? 0}
                    </p>
                    <p className="text-xs text-slate-500">Total Files</p>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                    <FileCode2 className="h-4 w-4 text-brand-600" />
                    <p className="mt-2 text-2xl font-bold text-brand-700">
                      {stats.supportedFiles ?? 0}
                    </p>
                    <p className="text-xs text-slate-500">Supported JS / TS</p>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                    <Folder className="h-4 w-4 text-slate-500" />
                    <p className="mt-2 text-2xl font-bold text-slate-900">
                      {stats.totalFolders ?? 0}
                    </p>
                    <p className="text-xs text-slate-500">Folders</p>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                    <ShieldAlert className="h-4 w-4 text-amber-600" />
                    <p className="mt-2 text-2xl font-bold text-slate-900">
                      {stats.skippedFiles ?? 0}
                    </p>
                    <p className="text-xs text-slate-500">Skipped Files</p>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                    <HardDrive className="h-4 w-4 text-slate-500" />
                    <p className="mt-2 text-2xl font-bold text-slate-900">
                      {formatBytes(stats.totalSizeBytes ?? 0)}
                    </p>
                    <p className="text-xs text-slate-500">Scanned Size</p>
                  </div>
                </div>
              </section>

              {/* AST Dependency Analysis Statistics */}
              <section>
                <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-slate-500">
                  Dependency Analysis Statistics
                </h2>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
                  <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                    <Link2 className="h-4 w-4 text-indigo-600" />
                    <p className="mt-2 text-2xl font-bold text-indigo-700">
                      {stats.internalDependencies ?? 0}
                    </p>
                    <p className="text-xs text-slate-500">Internal Dependencies</p>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                    <Package className="h-4 w-4 text-amber-600" />
                    <p className="mt-2 text-2xl font-bold text-amber-700">
                      {stats.externalDependencies ?? 0}
                    </p>
                    <p className="text-xs text-slate-500">External Packages</p>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                    <Unlink2 className="h-4 w-4 text-rose-600" />
                    <p className="mt-2 text-2xl font-bold text-rose-700">
                      {stats.unresolvedDependencies ?? 0}
                    </p>
                    <p className="text-xs text-slate-500">Unresolved Imports</p>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                    <AlertTriangle className="h-4 w-4 text-orange-600" />
                    <p className="mt-2 text-2xl font-bold text-slate-900">
                      {stats.parseErrors ?? 0}
                    </p>
                    <p className="text-xs text-slate-500">Parse Errors</p>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                    <CircleDashed className="h-4 w-4 text-slate-500" />
                    <p className="mt-2 text-2xl font-bold text-slate-900">
                      {stats.isolatedFiles ?? 0}
                    </p>
                    <p className="text-xs text-slate-500">Isolated Files</p>
                  </div>
                </div>
              </section>

              {/* Safety exclusions summary */}
              <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <h2 className="text-sm font-semibold text-slate-900">Archive Hygiene Summary</h2>
                <div className="mt-3 grid gap-3 text-sm text-slate-600 sm:grid-cols-2">
                  <div className="rounded-lg bg-slate-50 px-4 py-3">
                    <span className="font-semibold text-slate-900">
                      {stats.ignoredEntries ?? 0}
                    </span>{' '}
                    generated / vendor entries ignored (e.g. <code>node_modules</code>,{' '}
                    <code>.git</code>, <code>dist</code>, <code>build</code>).
                  </div>
                  <div className="rounded-lg bg-slate-50 px-4 py-3">
                    <span className="font-semibold text-slate-900">
                      {stats.excludedSensitiveFiles ?? 0}
                    </span>{' '}
                    sensitive files excluded (e.g. <code>.env</code>, keys, credentials).
                  </div>
                </div>
              </section>

              {/* Honest storage notice */}
              <section className="flex items-start gap-3 rounded-xl border border-brand-200 bg-brand-50/70 p-5 text-sm text-slate-700">
                <Info className="mt-0.5 h-5 w-5 shrink-0 text-brand-600" />
                <div>
                  <h3 className="font-semibold text-slate-900">Source code is never stored</h3>
                  <p className="mt-1">
                    RepoLens stores only normalized file metadata, AST import/export relationships,
                    and calculated statistics in MongoDB. Both the uploaded ZIP archive and the
                    extracted temporary directory are deleted immediately after analysis.
                  </p>
                </div>
              </section>
            </>
          )
        )}
      </div>
    </AppShell>
  );
}
