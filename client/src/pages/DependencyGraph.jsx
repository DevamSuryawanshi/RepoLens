import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import axios from 'axios';
import {
  AlertCircle,
  ArrowLeft,
  FileCode2,
  FolderTree,
  GitBranch,
  Info,
  Loader2,
  Package,
  Unlink2,
} from 'lucide-react';
import AppShell from '../components/layout/AppShell';
import DependencyGraphView from '../components/graph/DependencyGraphView';
import {
  fetchRepositoryAnalysis,
  fetchRepositoryDependencies,
  fetchRepositoryFileDetail,
  parseRepositoryError,
} from '../services/repositoryApi';
import { formatBytes } from '../utils/formatBytes';

const TYPE_FILTERS = [
  { label: 'All types', value: '' },
  { label: 'Internal only', value: 'internal' },
  { label: 'External only', value: 'external' },
  { label: 'Unresolved only', value: 'unresolved' },
];

const LIMIT_OPTIONS = [50, 100, 200];

export default function DependencyGraph() {
  const { id } = useParams();

  const [repoSummary, setRepoSummary] = useState(null);
  const [dependencies, setDependencies] = useState([]);
  const [pagination, setPagination] = useState({ total: 0, limit: 100 });
  const [dependencyType, setDependencyType] = useState('');
  const [limit, setLimit] = useState(100);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notFound, setNotFound] = useState(false);

  const [selectedNode, setSelectedNode] = useState(null);
  const [selectedFileDetail, setSelectedFileDetail] = useState(null);
  const [loadingFileDetail, setLoadingFileDetail] = useState(false);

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

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    setNotFound(false);
    setSelectedNode(null);
    setSelectedFileDetail(null);

    fetchRepositoryDependencies(id, {
      dependencyType,
      page: 1,
      limit,
      signal: controller.signal,
    })
      .then((res) => {
        if (controller.signal.aborted) return;
        setDependencies(res?.data?.dependencies || []);
        setPagination(res?.data?.pagination || { total: 0, limit });
      })
      .catch((err) => {
        if (controller.signal.aborted || axios.isCancel(err) || err?.code === 'ERR_CANCELED') {
          return;
        }
        if (err?.response?.status === 404 || err?.response?.status === 400) {
          setNotFound(true);
        } else {
          setError(parseRepositoryError(err, 'Failed to load dependency graph data.').message);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [id, dependencyType, limit]);

  // Fetch authoritative file metadata when clicking an internal file node
  useEffect(() => {
    if (!selectedNode?.data?.fileId) {
      setSelectedFileDetail(null);
      return undefined;
    }

    const controller = new AbortController();
    setLoadingFileDetail(true);

    fetchRepositoryFileDetail(id, selectedNode.data.fileId, { signal: controller.signal })
      .then((res) => {
        if (!controller.signal.aborted) {
          setSelectedFileDetail(res?.data || null);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setSelectedFileDetail(null);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingFileDetail(false);
      });

    return () => controller.abort();
  }, [id, selectedNode]);

  // Compute real callers for a selected external/unresolved node from loaded edges
  const referencedBy = useMemo(() => {
    if (!selectedNode || selectedNode.data?.nodeKind === 'internal') return [];
    const targetSpecifier = selectedNode.data?.label;
    return dependencies
      .filter(
        (d) =>
          d.dependencyType === selectedNode.data?.nodeKind &&
          d.importSource === targetSpecifier &&
          d.sourceFile?.path
      )
      .map((d) => d.sourceFile.path);
  }, [selectedNode, dependencies]);

  const isTruncated = pagination.total > dependencies.length;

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
              Dependency Graph
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Click any node to highlight its direct incoming and outgoing dependencies.
            </p>
          </div>

          <Link
            to={`/repositories/${id}/explorer`}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
          >
            <FolderTree className="h-4 w-4" />
            Open File Explorer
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
          <>
            {/* Controls & Legend */}
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
              <div className="flex flex-wrap items-center gap-3">
                <select
                  value={dependencyType}
                  onChange={(e) => setDependencyType(e.target.value)}
                  aria-label="Filter dependency type"
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
                >
                  {TYPE_FILTERS.map((opt) => (
                    <option key={opt.label} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>

                <select
                  value={limit}
                  onChange={(e) => setLimit(Number(e.target.value))}
                  aria-label="Maximum dependency edges displayed"
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
                >
                  {LIMIT_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      Show up to {opt} edges
                    </option>
                  ))}
                </select>

                <span className="text-xs text-slate-500">
                  Showing {dependencies.length} of {pagination.total} relationships
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block h-0.5 w-5 bg-indigo-600" />
                  Internal file
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block h-0.5 w-5 border-t-2 border-dashed border-amber-500" />
                  External package
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block h-0.5 w-5 border-t-2 border-dotted border-rose-500" />
                  Unresolved import
                </span>
              </div>
            </div>

            {isTruncated && (
              <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-800">
                <Info className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  Displaying the first {dependencies.length} of {pagination.total} dependencies to
                  keep the graph readable. Use the type filter or increase the edge limit above.
                </span>
              </div>
            )}

            {loading ? (
              <div className="flex h-[480px] flex-col items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 shadow-sm">
                <Loader2 className="h-7 w-7 animate-spin text-brand-600" />
                <p className="mt-3 text-sm font-medium">Building dependency graph...</p>
              </div>
            ) : error ? (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-700"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            ) : dependencies.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white px-6 py-20 text-center">
                <GitBranch className="h-8 w-8 text-slate-300" />
                <h2 className="mt-3 text-base font-semibold text-slate-800">
                  No dependencies to visualize
                </h2>
                <p className="mt-1 max-w-md text-sm text-slate-500">
                  {dependencyType
                    ? 'No relationships match the selected dependency filter.'
                    : 'No imports, require() calls, or re-exports were detected in this repository.'}
                </p>
              </div>
            ) : (
              <div className="grid gap-5 xl:grid-cols-[1fr_320px]">
                <DependencyGraphView
                  dependencies={dependencies}
                  selectedNodeId={selectedNode?.id || null}
                  onSelectNode={setSelectedNode}
                />

                {/* Side Node Inspector */}
                <aside className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                  <h2 className="text-sm font-semibold text-slate-900">Node Inspector</h2>

                  {!selectedNode ? (
                    <p className="mt-3 text-xs leading-relaxed text-slate-500">
                      Click any file, external package, or unresolved import node in the graph to
                      inspect its details and highlight connected edges. Click the empty canvas to
                      reset.
                    </p>
                  ) : selectedNode.data?.nodeKind === 'internal' ? (
                    loadingFileDetail ? (
                      <div className="flex items-center gap-2 py-8 text-xs text-slate-500">
                        <Loader2 className="h-4 w-4 animate-spin text-brand-600" />
                        Loading file metadata...
                      </div>
                    ) : (
                      <div className="mt-3 space-y-3 text-xs">
                        <div className="flex items-start gap-2">
                          <FileCode2 className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-slate-900">
                              {selectedNode.data.label}
                            </p>
                            <p className="break-all font-mono text-[11px] text-slate-500">
                              {selectedNode.data.fullPath}
                            </p>
                          </div>
                        </div>

                        {selectedFileDetail?.file && (
                          <dl className="grid grid-cols-2 gap-2 rounded-lg bg-slate-50 p-3">
                            <div>
                              <dt className="text-[10px] text-slate-500">Language</dt>
                              <dd className="font-semibold capitalize text-slate-800">
                                {selectedFileDetail.file.language}
                              </dd>
                            </div>
                            <div>
                              <dt className="text-[10px] text-slate-500">Size</dt>
                              <dd className="font-semibold text-slate-800">
                                {formatBytes(selectedFileDetail.file.sizeBytes)}
                              </dd>
                            </div>
                            <div>
                              <dt className="text-[10px] text-slate-500">Outgoing</dt>
                              <dd className="font-semibold text-slate-800">
                                {selectedFileDetail.outgoingDependencies?.length || 0}
                              </dd>
                            </div>
                            <div>
                              <dt className="text-[10px] text-slate-500">Incoming</dt>
                              <dd className="font-semibold text-slate-800">
                                {selectedFileDetail.incomingDependencies?.length || 0}
                              </dd>
                            </div>
                          </dl>
                        )}

                        <Link
                          to={`/repositories/${id}/explorer`}
                          className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-medium text-white hover:bg-slate-800"
                        >
                          <FolderTree className="h-3.5 w-3.5" />
                          Inspect in Explorer
                        </Link>
                      </div>
                    )
                  ) : (
                    <div className="mt-3 space-y-3 text-xs">
                      <div className="flex items-start gap-2">
                        {selectedNode.data.nodeKind === 'external' ? (
                          <Package className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                        ) : (
                          <Unlink2 className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                        )}
                        <div className="min-w-0">
                          <p className="break-all font-mono font-semibold text-slate-900">
                            {selectedNode.data.label}
                          </p>
                          <p className="mt-0.5 capitalize text-slate-500">
                            {selectedNode.data.nodeKind === 'external'
                              ? 'External package dependency'
                              : 'Unresolved relative import'}
                          </p>
                        </div>
                      </div>

                      <div>
                        <p className="font-medium text-slate-700">
                          Referenced by ({referencedBy.length})
                        </p>
                        <ul className="mt-1.5 max-h-60 space-y-1 overflow-y-auto">
                          {referencedBy.map((filePath) => (
                            <li
                              key={filePath}
                              className="truncate rounded bg-slate-50 px-2 py-1 font-mono text-[11px] text-slate-600"
                            >
                              {filePath}
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  )}
                </aside>
              </div>
            )}
          </>
        )}
      </div>
    </AppShell>
  );
}
