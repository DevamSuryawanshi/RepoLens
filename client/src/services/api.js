import axios from 'axios';

export const TOKEN_STORAGE_KEY = 'repolens_token';
export const UNAUTHORIZED_EVENT = 'repolens:unauthorized';

/**
 * Shared Axios instance for all backend API calls.
 * In development, "/api" is proxied to http://localhost:5000 by Vite.
 */
const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api',
  timeout: 30000,
});

// Attach JWT Authorization: Bearer token when available
api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_STORAGE_KEY);
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Handle expired/invalid JWTs (HTTP 401) consistently for authenticated requests.
// Ignore /auth/login and /auth/register so invalid-credential errors stay on the form
// instead of triggering a global logout event or redirect loop.
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status;
    const requestUrl = String(error?.config?.url || '');
    const isAuthCredentialEndpoint =
      requestUrl.includes('/auth/login') || requestUrl.includes('/auth/register');

    const sentAuthHeader = Boolean(
      error?.config?.headers?.Authorization || error?.config?.headers?.get?.('Authorization')
    );

    if (status === 401 && !isAuthCredentialEndpoint && sentAuthHeader) {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
      window.dispatchEvent(new CustomEvent(UNAUTHORIZED_EVENT));
    }

    return Promise.reject(error);
  }
);

export default api;
