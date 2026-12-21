/**
 * Returns a safe internal redirect path from router location state.
 * Rejects protocol-relative URLs (//...), backslashes, and auth routes
 * to prevent open redirects and redirect loops.
 */
export const getSafeRedirectPath = (fromLocation) => {
  const candidate = fromLocation?.pathname;
  if (
    typeof candidate === 'string' &&
    candidate.startsWith('/') &&
    !candidate.startsWith('//') &&
    !candidate.includes('\\') &&
    candidate !== '/login' &&
    candidate !== '/register'
  ) {
    return candidate;
  }
  return '/dashboard';
};
