import { FolderTree } from 'lucide-react';
import FileTreeNode from './FileTreeNode';

export default function FileTree({
  nodes,
  expandedFolders,
  selectedFileId,
  onToggleFolder,
  onSelectFile,
  onExpandAll,
  onCollapseAll,
}) {
  if (!nodes || nodes.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center px-4 py-12 text-center text-slate-500">
        <FolderTree className="h-7 w-7 text-slate-300" />
        <p className="mt-2.5 text-sm font-medium text-slate-700">No matching files</p>
        <p className="mt-1 text-xs text-slate-500">
          Try clearing the search query or changing the extension filter.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col">
      <div className="flex items-center justify-end gap-2 border-b border-slate-100 px-3 py-2 text-xs">
        <button
          type="button"
          onClick={onExpandAll}
          className="font-medium text-slate-500 hover:text-brand-600"
        >
          Expand all
        </button>
        <span className="text-slate-300">|</span>
        <button
          type="button"
          onClick={onCollapseAll}
          className="font-medium text-slate-500 hover:text-brand-600"
        >
          Collapse all
        </button>
      </div>

      <ul className="max-h-[540px] space-y-0.5 overflow-y-auto p-2" role="tree">
        {nodes.map((node) => (
          <FileTreeNode
            key={node.type === 'folder' ? `dir:${node.path}` : node.file._id}
            node={node}
            depth={0}
            expandedFolders={expandedFolders}
            selectedFileId={selectedFileId}
            onToggleFolder={onToggleFolder}
            onSelectFile={onSelectFile}
          />
        ))}
      </ul>
    </div>
  );
}
