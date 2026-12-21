import { Navigate, useLocation } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { getSafeRedirectPath } from '../../utils/authRedirect';

/**
 * Wraps public auth pages (/login, /register).
 * Shows a loading state while session restoration runs so authenticated users
 * never briefly see the login/register form before being redirected.
 */
export default function PublicRoute({ children }) {
  const { isAuthenticated, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 text-slate-600">
        <Loader2 className="h-8 w-8 animate-spin text-brand-600" />
        <p className="mt-3 text-sm font-medium">Verifying your session...</p>
      </div>
    );
  }

  if (isAuthenticated) {
    return <Navigate to={getSafeRedirectPath(location.state?.from)} replace />;
  }

  return children;
}
