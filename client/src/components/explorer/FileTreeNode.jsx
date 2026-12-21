import { ChevronDown, ChevronRight, File, FileCode2, Folder, FolderOpen } from 'lucide-react';

/**
 * Recursive tree node rendering either a collapsible folder or a selectable file row.
 */
export default function FileTreeNode({
  node,
  depth = 0,
  expandedFolders,
  selectedFileId,
  onToggleFolder,
  onSelectFile,
}) {
  const indentStyle = { paddingLeft: `${depth * 14 + 8}px` };

  if (node.type === 'folder') {
    const isExpanded = expandedFolders.has(node.path);

    return (
      <li>
        <button
          type="button"
          onClick={() => onToggleFolder(node.path)}
          style={indentStyle}
          className="flex w-full items-center gap-1.5 rounded-md py-1.5 pr-2 text-left text-sm text-slate-700 transition-colors hover:bg-slate-100"
        >
          {isExpanded ? (
            <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
          )}
          {isExpanded ? (
            <FolderOpen className="h-4 w-4 shrink-0 text-brand-500" />
          ) : (
            <Folder className="h-4 w-4 shrink-0 text-slate-400" />
          )}
          <span className="truncate font-medium">{node.name}</span>
        </button>

        {isExpanded && node.children?.length > 0 && (
          <ul className="space-y-0.5">
            {node.children.map((child) => (
              <FileTreeNode
                key={child.type === 'folder' ? `dir:${child.path}` : child.file._id}
                node={child}
                depth={depth + 1}
                expandedFolders={expandedFolders}
                selectedFileId={selectedFileId}
                onToggleFolder={onToggleFolder}
                onSelectFile={onSelectFile}
              />
            ))}
          </ul>
        )}
      </li>
    );
  }

  const { file } = node;
  const isSelected = selectedFileId === file._id;
  const FileIcon = file.isSupported ? FileCode2 : File;

  return (
    <li>
      <button
        type="button"
        onClick={() => onSelectFile(file)}
        style={indentStyle}
        className={`flex w-full items-center gap-2 rounded-md py-1.5 pr-2 text-left text-sm transition-colors ${
          isSelected
            ? 'bg-brand-50 font-medium text-brand-700 ring-1 ring-inset ring-brand-200'
            : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
        }`}
      >
        <FileIcon
          className={`h-4 w-4 shrink-0 ${
            file.parseStatus === 'failed'
              ? 'text-rose-500'
              : isSelected
              ? 'text-brand-600'
              : file.isSupported
              ? 'text-indigo-500'
              : 'text-slate-400'
          }`}
        />
        <span className="min-w-0 flex-1 truncate">{node.name}</span>
        {file.parseStatus === 'failed' && (
          <span
            title="Parse error"
            className="h-2 w-2 shrink-0 rounded-full bg-rose-500"
          />
        )}
        {file.extension && (
          <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-500">
            {file.extension}
          </span>
        )}
      </button>
    </li>
  );
}
