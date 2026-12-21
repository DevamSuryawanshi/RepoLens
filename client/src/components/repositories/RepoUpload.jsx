import { useState } from 'react';
import { AlertCircle, CheckCircle2, Loader2, Upload } from 'lucide-react';
import { parseRepositoryError, uploadRepositoryArchive } from '../../services/repositoryApi';
import UploadDropzone from './UploadDropzone';

const MAX_ZIP_SIZE_BYTES = 25 * 1024 * 1024; // Mirrors server env.limits.maxUploadSizeBytes

const validateZipFile = (candidate) => {
  if (!candidate) return 'Please select a .zip repository archive.';
  if (!candidate.name.toLowerCase().endsWith('.zip')) {
    return 'Only .zip repository archives are allowed.';
  }
  if (candidate.size === 0) {
    return 'Selected ZIP file is empty.';
  }
  if (candidate.size > MAX_ZIP_SIZE_BYTES) {
    return 'Archive exceeds the maximum allowed upload size of 25 MB.';
  }
  return '';
};

export default function RepoUpload({ onUploaded, onCancel }) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [file, setFile] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [uploadProgress, setUploadProgress] = useState(0);
  const [submitting, setSubmitting] = useState(false);

  const handleSelectFile = (nextFile) => {
    setServerError('');
    setSuccessMessage('');

    if (!nextFile) {
      setFile(null);
      setFieldErrors((prev) => ({ ...prev, file: '' }));
      return;
    }

    const fileError = validateZipFile(nextFile);
    if (fileError) {
      setFile(null);
      setFieldErrors((prev) => ({ ...prev, file: fileError }));
      return;
    }

    setFile(nextFile);
    setFieldErrors((prev) => ({ ...prev, file: '' }));

    // Suggest a clean repository name from the filename if the user hasn't typed one yet
    if (!name.trim()) {
      const suggested = nextFile.name.replace(/\.zip$/i, '').replace(/[_-]+/g, ' ').trim();
      if (suggested.length >= 2) {
        setName(suggested.slice(0, 100));
        setFieldErrors((prev) => ({ ...prev, name: '' }));
      }
    }
  };

  const validateForm = () => {
    const errors = {};
    const trimmedName = name.trim();
    const trimmedDescription = description.trim();

    if (!trimmedName) {
      errors.name = 'Repository name is required.';
    } else if (trimmedName.length < 2) {
      errors.name = 'Repository name must be at least 2 characters.';
    } else if (trimmedName.length > 100) {
      errors.name = 'Repository name cannot exceed 100 characters.';
    }

    if (trimmedDescription.length > 500) {
      errors.description = 'Description cannot exceed 500 characters.';
    }

    const fileError = validateZipFile(file);
    if (fileError) {
      errors.file = fileError;
    }

    return errors;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return; // Guard against duplicate submissions

    const errors = validateForm();
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    setSubmitting(true);
    setUploadProgress(0);
    setServerError('');
    setSuccessMessage('');

    try {
      const res = await uploadRepositoryArchive({
        name: name.trim(),
        description: description.trim(),
        file,
        onUploadProgress: (progressEvent) => {
          if (progressEvent.total) {
            const percent = Math.round((progressEvent.loaded * 100) / progressEvent.total);
            setUploadProgress(Math.min(percent, 100));
          }
        },
      });

      const uploadedRepo = res?.data?.repository;
      setName('');
      setDescription('');
      setFile(null);
      setFieldErrors({});
      setUploadProgress(100);
      setSuccessMessage(res?.message || 'Repository uploaded and scanned successfully.');

      if (onUploaded) {
        onUploaded(uploadedRepo);
      }
    } catch (err) {
      const parsed = parseRepositoryError(err, 'Failed to upload repository archive.');
      setServerError(parsed.message);
      if (Object.keys(parsed.fieldErrors).length > 0) {
        setFieldErrors((prev) => ({ ...prev, ...parsed.fieldErrors }));
      }
      setUploadProgress(0);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="mb-5 flex items-start justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Upload Repository ZIP</h2>
          <p className="mt-1 text-sm text-slate-600">
            Archives are validated, scanned safely without executing code, and cleaned up immediately
            after metadata extraction.
          </p>
        </div>
        {onCancel && (
          <button
            type="button"
            disabled={submitting}
            onClick={onCancel}
            className="text-sm font-medium text-slate-500 hover:text-slate-800 disabled:opacity-50"
          >
            Close
          </button>
        )}
      </div>

      {serverError && (
        <div
          role="alert"
          className="mb-4 flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{serverError}</span>
        </div>
      )}

      {successMessage && (
        <div
          role="status"
          className="mb-4 flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-700"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{successMessage}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label htmlFor="repo-name" className="block text-sm font-medium text-slate-700">
              Repository name <span className="text-rose-500">*</span>
            </label>
            <input
              id="repo-name"
              type="text"
              maxLength={100}
              value={name}
              disabled={submitting}
              onChange={(e) => {
                setName(e.target.value);
                setFieldErrors((prev) => ({ ...prev, name: '' }));
                if (serverError) setServerError('');
              }}
              placeholder="e.g. Payments API Service"
              className={`mt-1.5 w-full rounded-lg border bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                fieldErrors.name
                  ? 'border-rose-300 focus:border-rose-500 focus:ring-rose-200'
                  : 'border-slate-300 focus:border-brand-500 focus:ring-brand-100'
              }`}
            />
            {fieldErrors.name && <p className="mt-1 text-xs text-rose-600">{fieldErrors.name}</p>}
          </div>

          <div>
            <label htmlFor="repo-description" className="block text-sm font-medium text-slate-700">
              Description <span className="text-xs font-normal text-slate-400">(optional)</span>
            </label>
            <input
              id="repo-description"
              type="text"
              maxLength={500}
              value={description}
              disabled={submitting}
              onChange={(e) => {
                setDescription(e.target.value);
                setFieldErrors((prev) => ({ ...prev, description: '' }));
                if (serverError) setServerError('');
              }}
              placeholder="Short summary of the repository"
              className={`mt-1.5 w-full rounded-lg border bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                fieldErrors.description
                  ? 'border-rose-300 focus:border-rose-500 focus:ring-rose-200'
                  : 'border-slate-300 focus:border-brand-500 focus:ring-brand-100'
              }`}
            />
            {fieldErrors.description ? (
              <p className="mt-1 text-xs text-rose-600">{fieldErrors.description}</p>
            ) : (
              <p className="mt-1 text-right text-[11px] text-slate-400">
                {description.trim().length}/500
              </p>
            )}
          </div>
        </div>

        <div>
          <span className="mb-1.5 block text-sm font-medium text-slate-700">
            ZIP archive <span className="text-rose-500">*</span>
          </span>
          <UploadDropzone
            file={file}
            error={fieldErrors.file}
            disabled={submitting}
            onSelectFile={handleSelectFile}
          />
        </div>

        {submitting && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-medium text-slate-600">
              <span>{uploadProgress < 100 ? 'Uploading archive...' : 'Validating and scanning archive...'}</span>
              <span>{uploadProgress}%</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-brand-600 transition-all duration-200"
                style={{ width: `${uploadProgress}%` }}
              />
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-end gap-3 pt-1">
          {onCancel && (
            <button
              type="button"
              disabled={submitting}
              onClick={onCancel}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
            >
              Cancel
            </button>
          )}
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-brand-700 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Upload className="h-4 w-4" />
            )}
            {submitting ? 'Uploading & Scanning...' : 'Upload Repository'}
          </button>
        </div>
      </form>
    </section>
  );
}
