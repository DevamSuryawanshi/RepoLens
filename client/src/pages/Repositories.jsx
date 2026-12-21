import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import axios from 'axios';
import {
  AlertCircle,
  ArrowRight,
  FolderGit2,
  Loader2,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import AppShell from '../components/layout/AppShell';
import RepoStatusBadge from '../components/repositories/RepoStatusBadge';
import RepoUpload from '../components/repositories/RepoUpload';
import {
  deleteRepositoryById,
  fetchRepositories,
  parseRepositoryError,
} from '../services/repositoryApi';
import { formatBytes, formatDate } from '../utils/formatBytes';

export default function Repositories() {
  const [repositories, setRepositories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showUpload, setShowUpload] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  const loadRepositories = useCallback(async (signal) => {
    setLoading(true);
    setError('');

    try {
      const res = await fetchRepositories({ signal });
      if (signal?.aborted) return;
      setRepositories(res?.data?.repositories || []);
    } catch (err) {
      if (signal?.aborted || axios.isCancel(err) || err?.code === 'ERR_CANCELED') {
        return;
      }
      setError(parseRepositoryError(err, 'Failed to load repositories.').message);
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    loadRepositories(controller.signal);
    return () => controller.abort();
  }, [loadRepositories]);

  const handleUploaded = () => {
    setShowUpload(false);
    loadRepositories();
  };

  const handleDelete = async (repositoryId) => {
    setDeletingId(repositoryId);
    setError('');

    try {
      await deleteRepositoryById(repositoryId);
      setRepositories((prev) => prev.filter((repo) => repo._id !== repositoryId));
      setConfirmDeleteId(null);
    } catch (err) {
      setError(parseRepositoryError(err, 'Failed to delete repository.').message);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-6xl space-y-6">
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-brand-600">
              Repository Management
            </p>
            <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-900">Repositories</h1>
            <p className="mt-1.5 text-sm text-slate-600">
              Upload repository ZIP archives to validate, scan, and review their structural metadata.
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => loadRepositories()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-60"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              type="button"
              onClick={() => setShowUpload((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-brand-700"
            >
              <Plus className="h-4 w-4" />
              {showUpload ? 'Hide Upload' : 'Upload ZIP'}
            </button>
          </div>
        </header>

        {showUpload && (
          <RepoUpload
            onUploaded={handleUploaded}
            onCancel={() => setShowUpload(false)}
          />
        )}

        {error && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {loading ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white py-16 text-slate-500">
            <Loader2 className="h-7 w-7 animate-spin text-brand-600" />
            <p className="mt-3 text-sm font-medium">Loading your repositories...</p>
          </div>
        ) : repositories.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-brand-50 text-brand-600">
              <FolderGit2 className="h-6 w-6" />
            </div>
            <h2 className="mt-4 text-lg font-semibold text-slate-900">No repositories yet</h2>
            <p className="mt-1.5 max-w-md text-sm text-slate-600">
              Upload your first JavaScript or TypeScript project archive (.zip) to inspect its file
              counts, folders, and supported modules.
            </p>
            <button
              type="button"
              onClick={() => setShowUpload(true)}
              className="mt-5 inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-brand-700"
            >
              <Plus className="h-4 w-4" />
              Upload Repository
            </button>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {repositories.map((repo) => {
              const stats = repo.stats || {};
              const isConfirming = confirmDeleteId === repo._id;
              const isDeleting = deletingId === repo._id;

              return (
                <article
                  key={repo._id}
                  className="flex flex-col rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition-shadow hover:shadow-md"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <Link
                        to={`/repositories/${repo._id}`}
                        className="block truncate text-base font-semibold text-slate-900 hover:text-brand-600"
                      >
                        {repo.name}
                      </Link>
                      <p className="mt-0.5 truncate font-mono text-xs text-slate-500">
                        {repo.originalFileName} · {formatBytes(repo.archiveSizeBytes)}
                      </p>
                    </div>
                    <RepoStatusBadge status={repo.status} />
                  </div>

                  <p className="mt-3 line-clamp-2 min-h-[2.5rem] text-sm text-slate-600">
                    {repo.description || 'No description provided.'}
                  </p>

                  <dl className="mt-4 grid grid-cols-3 gap-2 rounded-lg bg-slate-50 p-3 text-center">
                    <div>
                      <dt className="text-[11px] font-medium text-slate-500">Files</dt>
                      <dd className="mt-0.5 text-sm font-semibold text-slate-900">
                        {stats.totalFiles ?? 0}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[11px] font-medium text-slate-500">Folders</dt>
                      <dd className="mt-0.5 text-sm font-semibold text-slate-900">
                        {stats.totalFolders ?? 0}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[11px] font-medium text-slate-500">JS / TS</dt>
                      <dd className="mt-0.5 text-sm font-semibold text-brand-700">
                        {stats.supportedFiles ?? 0}
                      </dd>
                    </div>
                  </dl>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3.5">
                    <span className="text-xs text-slate-500">
                      Uploaded {formatDate(repo.createdAt)}
                    </span>

                    <div className="flex items-center gap-2">
                      {isConfirming ? (
                        <>
                          <button
                            type="button"
                            disabled={isDeleting}
                            onClick={() => setConfirmDeleteId(null)}
                            className="rounded-md px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 disabled:opacity-50"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={isDeleting}
                            onClick={() => handleDelete(repo._id)}
                            className="inline-flex items-center gap-1 rounded-md bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
                          >
                            {isDeleting && <Loader2 className="h-3 w-3 animate-spin" />}
                            Confirm Delete
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(repo._id)}
                            aria-label={`Delete ${repo.name}`}
                            className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                          <Link
                            to={`/repositories/${repo._id}`}
                            className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-slate-800"
                          >
                            View details
                            <ArrowRight className="h-3.5 w-3.5" />
                          </Link>
                        </>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </AppShell>
  );
}
