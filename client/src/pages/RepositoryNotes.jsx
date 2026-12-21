import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import axios from 'axios';
import {
  AlertCircle,
  ArrowLeft,
  Loader2,
  NotebookPen,
  Plus,
} from 'lucide-react';
import AppShell from '../components/layout/AppShell';
import NoteCard from '../components/notes/NoteCard';
import NoteEditor from '../components/notes/NoteEditor';
import {
  createRepositoryNote,
  deleteRepositoryNote,
  fetchRepositoryAnalysis,
  fetchRepositoryNotes,
  parseRepositoryError,
  updateRepositoryNote,
} from '../services/repositoryApi';

export default function RepositoryNotes() {
  const { id } = useParams();

  const [repoSummary, setRepoSummary] = useState(null);
  const [notes, setNotes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState('');

  const [showEditor, setShowEditor] = useState(false);
  const [editingNote, setEditingNote] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  const loadNotes = useCallback(
    async (signal) => {
      setLoading(true);
      setError('');
      setNotFound(false);

      try {
        const res = await fetchRepositoryNotes(id, { signal });
        if (signal?.aborted) return;
        setNotes(res?.data?.notes || []);
      } catch (err) {
        if (signal?.aborted || axios.isCancel(err) || err?.code === 'ERR_CANCELED') {
          return;
        }
        if (err?.response?.status === 404 || err?.response?.status === 400) {
          setNotFound(true);
        } else {
          setError(parseRepositoryError(err, 'Failed to load technical notes.').message);
        }
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [id]
  );

  useEffect(() => {
    const controller = new AbortController();

    fetchRepositoryAnalysis(id, { signal: controller.signal })
      .then((res) => {
        if (!controller.signal.aborted) {
          setRepoSummary(res?.data || null);
        }
      })
      .catch(() => {
        // Not critical — loadNotes below handles 404/error state authoritatively
      });

    loadNotes(controller.signal);
    return () => controller.abort();
  }, [id, loadNotes]);

  const handleSaveNote = async (payload) => {
    if (editingNote?._id) {
      const res = await updateRepositoryNote(id, editingNote._id, payload);
      const updated = res?.data?.note;
      if (updated) {
        setNotes((prev) =>
          [updated, ...prev.filter((n) => n._id !== updated._id)]
        );
      }
      setEditingNote(null);
      setShowEditor(false);
    } else {
      const res = await createRepositoryNote(id, payload);
      const created = res?.data?.note;
      if (created) {
        setNotes((prev) => [created, ...prev]);
      }
      setShowEditor(false);
    }
  };

  const handleDeleteNote = async (noteId) => {
    setDeletingId(noteId);
    setError('');

    try {
      await deleteRepositoryNote(id, noteId);
      setNotes((prev) => prev.filter((n) => n._id !== noteId));
      setConfirmDeleteId(null);
      if (editingNote?._id === noteId) {
        setEditingNote(null);
        setShowEditor(false);
      }
    } catch (err) {
      setError(parseRepositoryError(err, 'Failed to delete note.').message);
    } finally {
      setDeletingId(null);
    }
  };

  const openCreateEditor = () => {
    setEditingNote(null);
    setShowEditor(true);
  };

  const openEditEditor = (note) => {
    setEditingNote(note);
    setShowEditor(true);
  };

  const closeEditor = () => {
    setEditingNote(null);
    setShowEditor(false);
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-4xl space-y-6">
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
              Technical Notes
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Keep architecture observations, module insights, and follow-up tasks tied to this
              repository.
            </p>
          </div>

          {!notFound && (
            <button
              type="button"
              onClick={showEditor && !editingNote ? closeEditor : openCreateEditor}
              className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-brand-700"
            >
              <Plus className="h-4 w-4" />
              {showEditor && !editingNote ? 'Hide Editor' : 'New Note'}
            </button>
          )}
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
            {showEditor && (
              <NoteEditor
                initialNote={editingNote}
                onSave={handleSaveNote}
                onCancel={closeEditor}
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
                <p className="mt-3 text-sm font-medium">Loading technical notes...</p>
              </div>
            ) : notes.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-brand-50 text-brand-600">
                  <NotebookPen className="h-6 w-6" />
                </div>
                <h2 className="mt-4 text-base font-semibold text-slate-900">No notes yet</h2>
                <p className="mt-1 max-w-md text-sm text-slate-600">
                  Capture key architectural findings, dependency risks, or refactoring ideas for this
                  repository.
                </p>
                {!showEditor && (
                  <button
                    type="button"
                    onClick={openCreateEditor}
                    className="mt-5 inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
                  >
                    <Plus className="h-4 w-4" />
                    Write First Note
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                {notes.map((note) => (
                  <NoteCard
                    key={note._id}
                    note={note}
                    isConfirmingDelete={confirmDeleteId === note._id}
                    isDeleting={deletingId === note._id}
                    onEdit={openEditEditor}
                    onRequestDelete={(noteId) => setConfirmDeleteId(noteId)}
                    onCancelDelete={() => setConfirmDeleteId(null)}
                    onConfirmDelete={handleDeleteNote}
                  />
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </AppShell>
  );
}
