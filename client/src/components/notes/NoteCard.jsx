import { Loader2, Pencil, Trash2 } from 'lucide-react';
import { formatDate } from '../../utils/formatBytes';

export default function NoteCard({
  note,
  isConfirmingDelete,
  isDeleting,
  onEdit,
  onRequestDelete,
  onCancelDelete,
  onConfirmDelete,
}) {
  return (
    <article className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="break-words text-base font-semibold text-slate-900">{note.title}</h3>
          <p className="mt-1 text-xs text-slate-500">
            Updated {formatDate(note.updatedAt || note.createdAt)}
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          {isConfirmingDelete ? (
            <>
              <button
                type="button"
                disabled={isDeleting}
                onClick={onCancelDelete}
                className="rounded-md px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => onConfirmDelete(note._id)}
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
                onClick={() => onEdit(note)}
                aria-label={`Edit note ${note.title}`}
                className="inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
              >
                <Pencil className="h-3.5 w-3.5" />
                Edit
              </button>
              <button
                type="button"
                onClick={() => onRequestDelete(note._id)}
                aria-label={`Delete note ${note.title}`}
                className="inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium text-slate-500 transition-colors hover:bg-rose-50 hover:text-rose-700"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete
              </button>
            </>
          )}
        </div>
      </div>

      <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-700">
        {note.content}
      </p>
    </article>
  );
}
