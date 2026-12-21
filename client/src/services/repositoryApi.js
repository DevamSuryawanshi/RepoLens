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

export const fetchRepositoryFiles = async (
  repositoryId,
  { extension, page = 1, limit = 100, signal } = {}
) => {
  const params = { page, limit };
  if (extension) {
    params.extension = extension;
  }
  const response = await api.get(`/repositories/${repositoryId}/files`, { params, signal });
  return response.data; // { success, data: { files, pagination } }
};

export const fetchRepositoryFileDetail = async (repositoryId, fileId, { signal } = {}) => {
  const response = await api.get(`/repositories/${repositoryId}/files/${fileId}`, { signal });
  return response.data; // { success, data: { file, outgoingDependencies, incomingDependencies, exports } }
};

export const fetchRepositoryDependencies = async (
  repositoryId,
  { dependencyType, page = 1, limit = 100, signal } = {}
) => {
  const params = { page, limit };
  if (dependencyType) {
    params.dependencyType = dependencyType;
  }
  const response = await api.get(`/repositories/${repositoryId}/dependencies`, { params, signal });
  return response.data; // { success, data: { dependencies, pagination } }
};

export const fetchRepositoryAnalysis = async (repositoryId, { signal } = {}) => {
  const response = await api.get(`/repositories/${repositoryId}/analysis`, { signal });
  return response.data; // { success, data: { repositoryId, name, status, errorMessage, analyzedAt, stats } }
};

export const fetchRepositoryNotes = async (repositoryId, { signal } = {}) => {
  const response = await api.get(`/repositories/${repositoryId}/notes`, { signal });
  return response.data; // { success, data: { notes } }
};

export const createRepositoryNote = async (repositoryId, { title, content }) => {
  const response = await api.post(`/repositories/${repositoryId}/notes`, { title, content });
  return response.data; // { success, message, data: { note } }
};

export const updateRepositoryNote = async (repositoryId, noteId, payload) => {
  const response = await api.patch(`/repositories/${repositoryId}/notes/${noteId}`, payload);
  return response.data; // { success, message, data: { note } }
};

export const deleteRepositoryNote = async (repositoryId, noteId) => {
  const response = await api.delete(`/repositories/${repositoryId}/notes/${noteId}`);
  return response.data; // { success, message, data: { id } }
};

export const fetchAnalyticsOverview = async ({ signal } = {}) => {
  const response = await api.get('/analytics/overview', { signal });
  return response.data; // { success, data: { summary, statusBreakdown, fileTypeDistribution, mostConnectedFiles, repositoryComparison } }
};

export const parseRepositoryError = (
  error,
  fallbackMessage = 'Unable to complete the repository request. Please try again.'
) => parseAuthError(error, fallbackMessage);
