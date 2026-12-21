import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import axios from 'axios';
import {
  AlertCircle,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  GitBranch,
  Loader2,
  Search,
} from 'lucide-react';
import AppShell from '../components/layout/AppShell';
import FileDetailsPanel from '../components/explorer/FileDetailsPanel';
import FileTree from '../components/explorer/FileTree';
import {
  fetchRepositoryAnalysis,
  fetchRepositoryFileDetail,
  fetchRepositoryFiles,
  parseRepositoryError,
} from '../services/repositoryApi';
import { buildFileTree, collectFolderPaths } from '../utils/fileTree';

const EXTENSION_OPTIONS = [
  { label: 'All extensions', value: '' },
  { label: '.js', value: '.js' },
  { label: '.jsx', value: '.jsx' },
  { label: '.ts', value: '.ts' },
  { label: '.tsx', value: '.tsx' },
  { label: '.mjs', value: '.mjs' },
  { label: '.cjs', value: '.cjs' },
  { label: '.json', value: '.json' },
  { label: '.md', value: '.md' },
  { label: '.css', value: '.css' },
];

const PAGE_SIZE = 100;

export default function RepositoryExplorer() {
  const { id } = useParams();

  const [repoSummary, setRepoSummary] = useState(null);
  const [files, setFiles] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: PAGE_SIZE, total: 0, totalPages: 0 });
  const [extensionFilter, setExtensionFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);

  const [loadingList, setLoadingList] = useState(true);
  const [listError, setListError] = useState('');
  const [notFound, setNotFound] = useState(false);

  const [expandedFolders, setExpandedFolders] = useState(new Set());
  const [selectedFileId, setSelectedFileId] = useState(null);
  const [fileDetail, setFileDetail] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [detailError, setDetailError] = useState('');

  // Load repository summary header once per repo ID
  useEffect(() => {
    const controller = new AbortController();
    fetchRepositoryAnalysis(id, { signal: controller.signal })
      .then((res) => {
        if (!controller.signal.aborted) {
          setRepoSummary(res?.data || null);
        }
      })
      .catch((err) => {
        if (controller.signal.aborted || axios.isCancel(err) || err?.code === 'ERR_CANCELED') {
          return;
        }
        if (err?.response?.status === 404 || err?.response?.status === 400) {
          setNotFound(true);
        }
      });
    return () => controller.abort();
  }, [id]);

  // Fetch paginated files whenever repo, extension filter, or page changes
  useEffect(() => {
    const controller = new AbortController();
    setLoadingList(true);
    setListError('');
    setNotFound(false);

    fetchRepositoryFiles(id, {
      extension: extensionFilter,
      page,
      limit: PAGE_SIZE,
      signal: controller.signal,
    })
      .then((res) => {
        if (controller.signal.aborted) return;
        const fetchedFiles = res?.data?.files || [];
        setFiles(fetchedFiles);
        setPagination(
          res?.data?.pagination || { page, limit: PAGE_SIZE, total: fetchedFiles.length, totalPages: 1 }
        );

        // Expand top-level folders automatically for immediate readability
        const tree = buildFileTree(fetchedFiles);
        const initialExpanded = new Set(tree.filter((n) => n.type === 'folder').map((n) => n.path));
        setExpandedFolders(initialExpanded);
      })
      .catch((err) => {
        if (controller.signal.aborted || axios.isCancel(err) || err?.code === 'ERR_CANCELED') {
          return;
        }
        if (err?.response?.status === 404 || err?.response?.status === 400) {
          setNotFound(true);
        } else {
          setListError(parseRepositoryError(err, 'Failed to load repository files.').message);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingList(false);
      });

    return () => controller.abort();
  }, [id, extensionFilter, page]);

  // Fetch individual file metadata + incoming/outgoing dependencies
  useEffect(() => {
    if (!selectedFileId) {
      setFileDetail(null);
      setDetailError('');
      return undefined;
    }

    const controller = new AbortController();
    setLoadingDetail(true);
    setDetailError('');

    fetchRepositoryFileDetail(id, selectedFileId, { signal: controller.signal })
      .then((res) => {
        if (!controller.signal.aborted) {
          setFileDetail(res?.data || null);
        }
      })
      .catch((err) => {
        if (controller.signal.aborted || axios.isCancel(err) || err?.code === 'ERR_CANCELED') {
          return;
        }
        setDetailError(parseRepositoryError(err, 'Failed to load file details.').message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingDetail(false);
      });

    return () => controller.abort();
  }, [id, selectedFileId]);

  const filteredFiles = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return files;
    return files.filter(
      (f) =>
        String(f.name || '').toLowerCase().includes(query) ||
        String(f.path || '').toLowerCase().includes(query)
    );
  }, [files, searchQuery]);

  const treeNodes = useMemo(() => buildFileTree(filteredFiles), [filteredFiles]);

  const handleToggleFolder = useCallback((folderPath) => {
    setExpandedFolders((prev) => {
      const next = new Set(prev);
      if (next.has(folderPath)) next.delete(folderPath);
      else next.add(folderPath);
      return next;
    });
  }, []);

  const handleExpandAll = useCallback(() => {
    setExpandedFolders(new Set(collectFolderPaths(treeNodes)));
  }, [treeNodes]);

  const handleCollapseAll = useCallback(() => {
    setExpandedFolders(new Set());
  }, []);

  const handleSelectFile = useCallback((file) => {
    setSelectedFileId(file._id);
  }, []);

  const handleExtensionChange = (e) => {
    setExtensionFilter(e.target.value);
    setPage(1);
    setSelectedFileId(null);
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-7xl space-y-5">
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <Link
              to={`/repositories/${id}`}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to {repoSummary?.name || 'Repository'}
            </Link>
            <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
              Repository Explorer
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Browse analyzed files, filter by extension, and inspect imports, exports, and
              dependency status.
            </p>
          </div>

          <Link
            to={`/repositories/${id}/graph`}
            className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-brand-700"
          >
            <GitBranch className="h-4 w-4" />
            View Dependency Graph
          </Link>
        </header>

        {notFound ? (
          <div className="rounded-xl border border-slate-200 bg-white p-10 text-center shadow-sm">
            <AlertCircle className="mx-auto h-9 w-9 text-slate-400" />
            <h2 className="mt-3 text-lg font-bold text-slate-900">Repository not found</h2>
            <p className="mt-1 text-sm text-slate-600">
              You may not have access to this repository or it may have been deleted.
            </p>
            <Link
              to="/repositories"
              className="mt-5 inline-flex rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
            >
              Return to Repositories
            </Link>
          </div>
        ) : (
          <div className="grid gap-5 lg:grid-cols-[340px_1fr]">
            {/* Left File Tree Sidebar */}
            <aside className="flex flex-col rounded-xl border border-slate-200 bg-white shadow-sm">
              <div className="space-y-2.5 border-b border-slate-200 p-3">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search loaded files..."
                    aria-label="Search files by name or path"
                    className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
                  />
                </div>

                <div className="flex items-center justify-between gap-2">
                  <select
                    value={extensionFilter}
                    onChange={handleExtensionChange}
                    aria-label="Filter by file extension"
                    className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
                  >
                    {EXTENSION_OPTIONS.map((opt) => (
                      <option key={opt.label} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  <span className="shrink-0 text-xs text-slate-500">
                    {filteredFiles.length} / {pagination.total}
                  </span>
                </div>
              </div>

              {loadingList ? (
                <div className="flex flex-col items-center justify-center py-16 text-slate-500">
                  <Loader2 className="h-6 w-6 animate-spin text-brand-600" />
                  <p className="mt-2 text-xs font-medium">Loading files...</p>
                </div>
              ) : listError ? (
                <div
                  role="alert"
                  className="m-3 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{listError}</span>
                </div>
              ) : (
                <FileTree
                  nodes={treeNodes}
                  expandedFolders={expandedFolders}
                  selectedFileId={selectedFileId}
                  onToggleFolder={handleToggleFolder}
                  onSelectFile={handleSelectFile}
                  onExpandAll={handleExpandAll}
                  onCollapseAll={handleCollapseAll}
                />
              )}

              {pagination.totalPages > 1 && (
                <div className="flex items-center justify-between border-t border-slate-200 px-3 py-2.5 text-xs text-slate-600">
                  <button
                    type="button"
                    disabled={page <= 1 || loadingList}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="inline-flex items-center gap-1 rounded border border-slate-300 px-2 py-1 font-medium hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    Prev
                  </button>
                  <span>
                    Page {pagination.page} of {pagination.totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={page >= pagination.totalPages || loadingList}
                    onClick={() => setPage((p) => p + 1)}
                    className="inline-flex items-center gap-1 rounded border border-slate-300 px-2 py-1 font-medium hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Next
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </aside>

            {/* Right Metadata & Dependency Panel */}
            <div className="min-w-0">
              <FileDetailsPanel
                detail={fileDetail}
                loading={loadingDetail}
                error={detailError}
                onSelectInternalFileId={(fileId) => setSelectedFileId(fileId)}
              />
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
