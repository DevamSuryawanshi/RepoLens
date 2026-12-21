import axios from 'axios';

/**
 * Shared Axios instance for all backend API calls.
 * In development, "/api" is proxied to http://localhost:5000 by Vite.
 */
const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api',
  timeout: 30000,
});

// Attach JWT Authorization: Bearer token when available (populated in Milestone 2)
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('repolens_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export default api;
