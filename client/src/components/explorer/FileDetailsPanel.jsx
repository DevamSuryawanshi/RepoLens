import {
  AlertCircle,
  ArrowDownLeft,
  ArrowUpRight,
  FileCode2,
  Info,
  Loader2,
  Package,
  Unlink2,
} from 'lucide-react';
import { formatBytes } from '../../utils/formatBytes';

const DEP_BADGE_STYLES = {
  internal: {
    label: 'Internal',
    className: 'bg-indigo-50 text-indigo-700 ring-indigo-200',
  },
  external: {
    label: 'External',
    className: 'bg-amber-50 text-amber-700 ring-amber-200',
  },
  unresolved: {
    label: 'Unresolved',
    className: 'bg-rose-50 text-rose-700 ring-rose-200',
  },
};

const PARSE_STATUS_STYLES = {
  parsed: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  skipped: 'bg-slate-100 text-slate-600 ring-slate-200',
  failed: 'bg-rose-50 text-rose-700 ring-rose-200',
};

function DependencyBadge({ type }) {
  const style = DEP_BADGE_STYLES[type] || DEP_BADGE_STYLES.unresolved;
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${style.className}`}
    >
      {style.label}
    </span>
  );
}

export default function FileDetailsPanel({
  detail,
  loading,
  error,
  onSelectInternalFileId,
}) {
  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white py-24 text-slate-500 shadow-sm">
        <Loader2 className="h-7 w-7 animate-spin text-brand-600" />
        <p className="mt-3 text-sm font-medium">Loading file metadata...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div
        role="alert"
        className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-700"
      >
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
        <span>{error}</span>
      </div>
    );
  }

  if (!detail?.file) {
    return (
      <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white px-6 py-24 text-center">
        <FileCode2 className="h-8 w-8 text-slate-300" />
        <h3 className="mt-3 text-base font-semibold text-slate-800">Select a file to inspect</h3>
        <p className="mt-1 max-w-sm text-sm text-slate-500">
          Choose any file from the tree to view its metadata, parse status, exports, and incoming or
          outgoing dependencies.
        </p>
      </div>
    );
  }

  const { file, outgoingDependencies = [], incomingDependencies = [], exports: fileExports = [] } =
    detail;

  return (
    <div className="space-y-5">
      {/* Metadata Header */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="truncate text-lg font-semibold text-slate-900">{file.name}</h2>
            <p className="mt-0.5 break-all font-mono text-xs text-slate-500">{file.path}</p>
          </div>
          <span
            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ring-1 ring-inset ${
              PARSE_STATUS_STYLES[file.parseStatus] || PARSE_STATUS_STYLES.skipped
            }`}
          >
            {file.parseStatus || 'skipped'}
          </span>
        </div>

        <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          <div className="rounded-lg bg-slate-50 p-3">
            <dt className="text-[11px] font-medium text-slate-500">Type / Language</dt>
            <dd className="mt-0.5 text-sm font-semibold capitalize text-slate-900">
              {file.language || 'other'}
            </dd>
          </div>
          <div className="rounded-lg bg-slate-50 p-3">
            <dt className="text-[11px] font-medium text-slate-500">Extension</dt>
            <dd className="mt-0.5 font-mono text-sm font-semibold text-slate-900">
              {file.extension || 'none'}
            </dd>
          </div>
          <div className="rounded-lg bg-slate-50 p-3">
            <dt className="text-[11px] font-medium text-slate-500">Size</dt>
            <dd className="mt-0.5 text-sm font-semibold text-slate-900">
              {formatBytes(file.sizeBytes)}
            </dd>
          </div>
          <div className="rounded-lg bg-slate-50 p-3">
            <dt className="text-[11px] font-medium text-slate-500">Imports</dt>
            <dd className="mt-0.5 text-sm font-semibold text-slate-900">{file.importCount ?? 0}</dd>
          </div>
          <div className="rounded-lg bg-slate-50 p-3">
            <dt className="text-[11px] font-medium text-slate-500">Exports</dt>
            <dd className="mt-0.5 text-sm font-semibold text-slate-900">{file.exportCount ?? 0}</dd>
          </div>
        </dl>

        {file.parseError && (
          <div className="mt-4 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <span className="font-semibold">Parse error: </span>
              <span>{file.parseError}</span>
            </div>
          </div>
        )}

        <div className="mt-4 flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50/80 px-3 py-2 text-xs text-slate-600">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500" />
          <span>Source code is not stored in RepoLens. Only structural metadata is displayed.</span>
        </div>
      </section>

      {/* Exports */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h3 className="text-sm font-semibold text-slate-900">
          Exports ({fileExports.length})
        </h3>
        {fileExports.length === 0 ? (
          <p className="mt-2 text-xs text-slate-500">No ES module exports detected in this file.</p>
        ) : (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {fileExports.map((expName) => (
              <span
                key={expName}
                className="rounded-md bg-slate-100 px-2 py-1 font-mono text-xs text-slate-800"
              >
                {expName}
              </span>
            ))}
          </div>
        )}
      </section>

      {/* Outgoing & Incoming Dependencies */}
      <div className="grid gap-5 xl:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-2">
            <ArrowUpRight className="h-4 w-4 text-brand-600" />
            <h3 className="text-sm font-semibold text-slate-900">
              Outgoing Imports ({outgoingDependencies.length})
            </h3>
          </div>

          {outgoingDependencies.length === 0 ? (
            <p className="mt-3 text-xs text-slate-500">No imports detected in this file.</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {outgoingDependencies.map((dep) => {
                const targetFile = dep.targetFile;
                const isInternalLink = dep.dependencyType === 'internal' && targetFile?._id;
                const Icon =
                  dep.dependencyType === 'external'
                    ? Package
                    : dep.dependencyType === 'unresolved'
                    ? Unlink2
                    : FileCode2;

                return (
                  <li
                    key={dep._id}
                    className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <Icon className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                        {isInternalLink ? (
                          <button
                            type="button"
                            onClick={() => onSelectInternalFileId(targetFile._id)}
                            className="truncate font-mono font-medium text-brand-700 hover:underline"
                          >
                            {targetFile.path}
                          </button>
                        ) : (
                          <span className="truncate font-mono font-medium text-slate-800">
                            {dep.importSource}
                          </span>
                        )}
                      </div>
                      <DependencyBadge type={dep.dependencyType} />
                    </div>

                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                      <span className="rounded bg-white px-1.5 py-0.5 ring-1 ring-slate-200">
                        {dep.kind || 'import'}
                      </span>
                      {dep.dependencyType === 'internal' && (
                        <span className="font-mono text-slate-500">from &quot;{dep.importSource}&quot;</span>
                      )}
                      {dep.importedNames?.length > 0 && (
                        <span className="truncate font-mono text-slate-600">
                          [{dep.importedNames.join(', ')}]
                        </span>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-2">
            <ArrowDownLeft className="h-4 w-4 text-emerald-600" />
            <h3 className="text-sm font-semibold text-slate-900">
              Incoming Dependents ({incomingDependencies.length})
            </h3>
          </div>

          {incomingDependencies.length === 0 ? (
            <p className="mt-3 text-xs text-slate-500">
              No internal files import this file.
            </p>
          ) : (
            <ul className="mt-3 space-y-2">
              {incomingDependencies.map((dep) => {
                const sourceFile = dep.sourceFile;
                return (
                  <li
                    key={dep._id}
                    className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      {sourceFile?._id ? (
                        <button
                          type="button"
                          onClick={() => onSelectInternalFileId(sourceFile._id)}
                          className="truncate font-mono font-medium text-brand-700 hover:underline"
                        >
                          {sourceFile.path}
                        </button>
                      ) : (
                        <span className="truncate font-mono text-slate-700">Unknown source</span>
                      )}
                      <DependencyBadge type={dep.dependencyType} />
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                      <span className="rounded bg-white px-1.5 py-0.5 ring-1 ring-slate-200">
                        {dep.kind || 'import'}
                      </span>
                      {dep.importedNames?.length > 0 && (
                        <span className="truncate font-mono text-slate-600">
                          [{dep.importedNames.join(', ')}]
                        </span>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
