import { useEffect, useState } from 'react';
import { AlertCircle, Loader2, Save } from 'lucide-react';
import { parseRepositoryError } from '../../services/repositoryApi';

export default function NoteEditor({
  initialNote = null,
  onSave,
  onCancel,
}) {
  const isEditing = Boolean(initialNote?._id);

  const [title, setTitle] = useState(initialNote?.title || '');
  const [content, setContent] = useState(initialNote?.content || '');
  const [fieldErrors, setFieldErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setTitle(initialNote?.title || '');
    setContent(initialNote?.content || '');
    setFieldErrors({});
    setServerError('');
  }, [initialNote]);

  const validate = () => {
    const errors = {};
    const trimmedTitle = title.trim();
    const trimmedContent = content.trim();

    if (!trimmedTitle) {
      errors.title = 'Title is required.';
    } else if (trimmedTitle.length < 2) {
      errors.title = 'Title must be at least 2 characters.';
    } else if (trimmedTitle.length > 120) {
      errors.title = 'Title cannot exceed 120 characters.';
    }

    if (!trimmedContent) {
      errors.content = 'Content is required.';
    } else if (trimmedContent.length > 5000) {
      errors.content = 'Content cannot exceed 5000 characters.';
    }

    return errors;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;

    const errors = validate();
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    setSubmitting(true);
    setServerError('');

    try {
      await onSave({
        title: title.trim(),
        content: content.trim(),
      });
      if (!isEditing) {
        setTitle('');
        setContent('');
        setFieldErrors({});
      }
    } catch (err) {
      const parsed = parseRepositoryError(err, 'Failed to save note. Please try again.');
      setServerError(parsed.message);
      if (Object.keys(parsed.fieldErrors).length > 0) {
        setFieldErrors((prev) => ({ ...prev, ...parsed.fieldErrors }));
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-base font-semibold text-slate-900">
          {isEditing ? 'Edit Technical Note' : 'New Technical Note'}
        </h2>
        {onCancel && (
          <button
            type="button"
            disabled={submitting}
            onClick={onCancel}
            className="text-xs font-medium text-slate-500 hover:text-slate-800 disabled:opacity-50"
          >
            Cancel
          </button>
        )}
      </div>

      {serverError && (
        <div
          role="alert"
          className="mb-4 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{serverError}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <div>
          <div className="flex items-center justify-between">
            <label htmlFor="note-title" className="block text-sm font-medium text-slate-700">
              Title <span className="text-rose-500">*</span>
            </label>
            <span className="text-[11px] text-slate-400">{title.trim().length}/120</span>
          </div>
          <input
            id="note-title"
            type="text"
            maxLength={120}
            value={title}
            disabled={submitting}
            onChange={(e) => {
              setTitle(e.target.value);
              setFieldErrors((prev) => ({ ...prev, title: '' }));
              if (serverError) setServerError('');
            }}
            placeholder="e.g. Auth middleware execution order"
            className={`mt-1.5 w-full rounded-lg border bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
              fieldErrors.title
                ? 'border-rose-300 focus:border-rose-500 focus:ring-rose-200'
                : 'border-slate-300 focus:border-brand-500 focus:ring-brand-100'
            }`}
          />
          {fieldErrors.title && <p className="mt-1 text-xs text-rose-600">{fieldErrors.title}</p>}
        </div>

        <div>
          <div className="flex items-center justify-between">
            <label htmlFor="note-content" className="block text-sm font-medium text-slate-700">
              Content <span className="text-rose-500">*</span>
            </label>
            <span className="text-[11px] text-slate-400">{content.trim().length}/5000</span>
          </div>
          <textarea
            id="note-content"
            rows={5}
            maxLength={5000}
            value={content}
            disabled={submitting}
            onChange={(e) => {
              setContent(e.target.value);
              setFieldErrors((prev) => ({ ...prev, content: '' }));
              if (serverError) setServerError('');
            }}
            placeholder="Record architecture observations, module responsibilities, or follow-up refactoring notes..."
            className={`mt-1.5 w-full resize-y rounded-lg border bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
              fieldErrors.content
                ? 'border-rose-300 focus:border-rose-500 focus:ring-rose-200'
                : 'border-slate-300 focus:border-brand-500 focus:ring-brand-100'
            }`}
          />
          {fieldErrors.content && (
            <p className="mt-1 text-xs text-rose-600">{fieldErrors.content}</p>
          )}
        </div>

        <div className="flex items-center justify-end gap-2.5">
          {onCancel && (
            <button
              type="button"
              disabled={submitting}
              onClick={onCancel}
              className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
            >
              Cancel
            </button>
          )}
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            {submitting ? 'Saving...' : isEditing ? 'Save Changes' : 'Create Note'}
          </button>
        </div>
      </form>
    </section>
  );
}
