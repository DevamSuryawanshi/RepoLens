import { useRef, useState } from 'react';
import { FileArchive, UploadCloud, X } from 'lucide-react';
import { formatBytes } from '../../utils/formatBytes';

/**
 * Accessible drag-and-drop / click picker for .zip repository archives.
 */
export default function UploadDropzone({ file, error, disabled, onSelectFile }) {
  const inputRef = useRef(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleDragOver = (e) => {
    e.preventDefault();
    if (!disabled) setIsDragging(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    if (disabled) return;
    const droppedFile = e.dataTransfer?.files?.[0] || null;
    if (droppedFile) onSelectFile(droppedFile);
  };

  const handleInputChange = (e) => {
    const selectedFile = e.target.files?.[0] || null;
    if (selectedFile) onSelectFile(selectedFile);
    // Reset input value so re-selecting the same file after fixing an error fires onChange
    e.target.value = '';
  };

  const openFilePicker = () => {
    if (!disabled) inputRef.current?.click();
  };

  return (
    <div>
      <input
        ref={inputRef}
        type="file"
        accept=".zip,application/zip,application/x-zip-compressed"
        className="hidden"
        disabled={disabled}
        onChange={handleInputChange}
      />

      {file ? (
        <div
          className={`flex items-center justify-between gap-3 rounded-lg border px-4 py-3 ${
            error ? 'border-rose-300 bg-rose-50/60' : 'border-brand-200 bg-brand-50/60'
          }`}
        >
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand-600/10 text-brand-700">
              <FileArchive className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-slate-900">{file.name}</p>
              <p className="text-xs text-slate-600">{formatBytes(file.size)}</p>
            </div>
          </div>

          <button
            type="button"
            disabled={disabled}
            onClick={() => onSelectFile(null)}
            aria-label="Remove selected file"
            className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-white hover:text-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : (
        <button
          type="button"
          disabled={disabled}
          onClick={openFilePicker}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className={`flex w-full flex-col items-center justify-center rounded-lg border-2 border-dashed px-6 py-8 text-center transition-colors focus:outline-none focus:ring-2 focus:ring-brand-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 ${
            error
              ? 'border-rose-300 bg-rose-50/40'
              : isDragging
              ? 'border-brand-500 bg-brand-50'
              : 'border-slate-300 bg-slate-50/60 hover:border-brand-400 hover:bg-brand-50/30'
          }`}
        >
          <div className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-brand-600 shadow-sm">
            <UploadCloud className="h-5 w-5" />
          </div>
          <p className="mt-3 text-sm font-medium text-slate-800">
            Drag and drop a <span className="font-mono text-xs">.zip</span> archive, or click to browse
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Maximum archive size: 25 MB. Generated folders and secret files are excluded automatically.
          </p>
        </button>
      )}

      {error && <p className="mt-1.5 text-xs text-rose-600">{error}</p>}
    </div>
  );
}
