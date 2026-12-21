import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { TOKEN_STORAGE_KEY, UNAUTHORIZED_EVENT } from '../services/api';
import { fetchCurrentUser, loginUser, registerUser } from '../services/authApi';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_STORAGE_KEY));
  const [user, setUser] = useState(null);
  // Start loading only when a stored token needs to be verified with the backend
  const [loading, setLoading] = useState(() => Boolean(localStorage.getItem(TOKEN_STORAGE_KEY)));
  const [sessionError, setSessionError] = useState('');

  const clearSession = useCallback(() => {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    setToken(null);
    setUser(null);
  }, []);

  const saveSession = useCallback((nextToken, nextUser) => {
    localStorage.setItem(TOKEN_STORAGE_KEY, nextToken);
    setToken(nextToken);
    setUser(nextUser);
    setSessionError('');
  }, []);

  // Keep React auth state in sync if any later authenticated API call returns HTTP 401
  useEffect(() => {
    const handleUnauthorized = () => {
      clearSession();
      setSessionError('Your session has expired. Please sign in again.');
    };

    window.addEventListener(UNAUTHORIZED_EVENT, handleUnauthorized);
    return () => {
      window.removeEventListener(UNAUTHORIZED_EVENT, handleUnauthorized);
    };
  }, [clearSession]);

  // Restore session once on initial app load if a token is stored in localStorage.
  // AbortController cancels the first in-flight request cleanly under React StrictMode in dev.
  useEffect(() => {
    const storedToken = localStorage.getItem(TOKEN_STORAGE_KEY);
    if (!storedToken) {
      setLoading(false);
      return undefined;
    }

    const controller = new AbortController();

    fetchCurrentUser({ signal: controller.signal })
      .then((res) => {
        if (controller.signal.aborted) return;
        const fetchedUser = res?.data?.user || null;
        if (fetchedUser) {
          setUser(fetchedUser);
          setToken(storedToken);
          setSessionError('');
        } else {
          // Unexpected empty profile response — do not leave a half-valid session
          clearSession();
        }
      })
      .catch((error) => {
        if (controller.signal.aborted || axios.isCancel(error) || error?.code === 'ERR_CANCELED') {
          return;
        }

        const status = error?.response?.status;
        if (status === 401) {
          // Backend explicitly rejected the token (invalid, expired, or deleted account)
          clearSession();
        } else {
          // Temporary network or 5xx server error: preserve the stored JWT so the user
          // isn't silently logged out, while keeping isAuthenticated false until verified.
          setUser(null);
          setSessionError(
            'Unable to verify your session right now. Please check that the server is running and refresh.'
          );
        }
      })
      .finally(() => {
        // Guard against StrictMode's aborted first mount ending loading early
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => {
      controller.abort();
    };
  }, [clearSession]);

  const login = useCallback(
    async (credentials) => {
      const res = await loginUser(credentials);
      const nextToken = res?.data?.token;
      const nextUser = res?.data?.user;
      if (!nextToken || !nextUser) {
        throw new Error('Unexpected response from login endpoint.');
      }
      saveSession(nextToken, nextUser);
      return nextUser;
    },
    [saveSession]
  );

  const register = useCallback(
    async (payload) => {
      const res = await registerUser(payload);
      const nextToken = res?.data?.token;
      const nextUser = res?.data?.user;
      if (!nextToken || !nextUser) {
        throw new Error('Unexpected response from register endpoint.');
      }
      saveSession(nextToken, nextUser);
      return nextUser;
    },
    [saveSession]
  );

  const logout = useCallback(() => {
    clearSession();
    setSessionError('');
  }, [clearSession]);

  const value = useMemo(
    () => ({
      user,
      token,
      loading,
      sessionError,
      isAuthenticated: Boolean(user && token),
      login,
      register,
      logout,
    }),
    [user, token, loading, sessionError, login, register, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used inside an <AuthProvider>.');
  }
  return context;
}
