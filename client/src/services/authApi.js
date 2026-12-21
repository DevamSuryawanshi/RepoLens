import api from './api';

/**
 * Frontend API wrappers for the existing Express auth endpoints.
 * All requests go through the shared Axios instance (`./api.js`),
 * which automatically attaches `Authorization: Bearer <token>`.
 */

export const registerUser = async ({ name, email, password }) => {
  const response = await api.post('/auth/register', { name, email, password });
  return response.data; // { success, message, data: { user, token } }
};

export const loginUser = async ({ email, password }) => {
  const response = await api.post('/auth/login', { email, password });
  return response.data; // { success, message, data: { user, token } }
};

export const fetchCurrentUser = async ({ signal } = {}) => {
  const response = await api.get('/auth/me', { signal });
  return response.data; // { success, data: { user } }
};

/**
 * Normalizes Axios/backend error responses into a friendly message
 * plus an optional map of field-specific validation errors.
 */
export const parseAuthError = (error, fallbackMessage = 'Something went wrong. Please try again.') => {
  const data = error?.response?.data;
  const message =
    data?.message ||
    (error?.request
      ? 'Unable to reach the server. Please check that the backend is running.'
      : error?.message || fallbackMessage);

  const fieldErrors = {};
  if (Array.isArray(data?.details)) {
    data.details.forEach((detail) => {
      if (detail?.field && detail?.message && !fieldErrors[detail.field]) {
        fieldErrors[detail.field] = detail.message;
      }
    });
  }

  return { message, fieldErrors };
};
