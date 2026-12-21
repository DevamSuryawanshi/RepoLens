import api from './api';
import { parseAuthError } from './authApi';

/**
 * Frontend API wrappers for /api/repositories endpoints.
 * Uses the shared Axios instance (`./api.js`), which attaches the Bearer JWT
 * and handles HTTP 401 session expiration automatically.
 */

export const uploadRepositoryArchive = async ({ name, description, file, onUploadProgress }) => {
  const formData = new FormData();
  formData.append('name', name);
  if (description) {
    formData.append('description', description);
  }
  formData.append('file', file);

  // Do NOT set Content-Type manually — Axios/browser automatically adds the multipart boundary.
  const response = await api.post('/repositories/upload', formData, {
    onUploadProgress,
  });
  return response.data; // { success, message, data: { repository } }
};

export const fetchRepositories = async ({ signal } = {}) => {
  const response = await api.get('/repositories', { signal });
  return response.data; // { success, data: { repositories } }
};

export const fetchRepositoryById = async (repositoryId, { signal } = {}) => {
  const response = await api.get(`/repositories/${repositoryId}`, { signal });
  return response.data; // { success, data: { repository } }
};

export const deleteRepositoryById = async (repositoryId) => {
  const response = await api.delete(`/repositories/${repositoryId}`);
  return response.data; // { success, message, data: { id } }
};

export const parseRepositoryError = (
  error,
  fallbackMessage = 'Unable to complete the repository request. Please try again.'
) => parseAuthError(error, fallbackMessage);
