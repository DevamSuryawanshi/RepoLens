import { Navigate, Route, Routes } from 'react-router-dom';
import ProtectedRoute from './components/layout/ProtectedRoute';
import PublicRoute from './components/layout/PublicRoute';
import Dashboard from './pages/Dashboard';
import DependencyGraph from './pages/DependencyGraph';
import Login from './pages/Login';
import Register from './pages/Register';
import RepoDetails from './pages/RepoDetails';
import Repositories from './pages/Repositories';
import RepositoryExplorer from './pages/RepositoryExplorer';
import RepositoryNotes from './pages/RepositoryNotes';

export default function App() {
  return (
    <Routes>
      {/* Public authentication routes (wait for session restore, redirect if signed in) */}
      <Route
        path="/login"
        element={
          <PublicRoute>
            <Login />
          </PublicRoute>
        }
      />
      <Route
        path="/register"
        element={
          <PublicRoute>
            <Register />
          </PublicRoute>
        }
      />

      {/* Protected application routes */}
      <Route
        path="/dashboard"
        element={
          <ProtectedRoute>
            <Dashboard />
          </ProtectedRoute>
        }
      />
      <Route
        path="/repositories"
        element={
          <ProtectedRoute>
            <Repositories />
          </ProtectedRoute>
        }
      />
      <Route
        path="/repositories/:id"
        element={
          <ProtectedRoute>
            <RepoDetails />
          </ProtectedRoute>
        }
      />
      <Route
        path="/repositories/:id/explorer"
        element={
          <ProtectedRoute>
            <RepositoryExplorer />
          </ProtectedRoute>
        }
      />
      <Route
        path="/repositories/:id/graph"
        element={
          <ProtectedRoute>
            <DependencyGraph />
          </ProtectedRoute>
        }
      />
      <Route
        path="/repositories/:id/notes"
        element={
          <ProtectedRoute>
            <RepositoryNotes />
          </ProtectedRoute>
        }
      />

      {/* Default and fallback redirects */}
      <Route path="/" element={<Navigate to="/dashboard" replace />} />
      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  );
}
