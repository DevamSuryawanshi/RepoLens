import { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  FolderGit2,
  GitBranch,
  LayoutDashboard,
  LogOut,
  Menu,
  NotebookPen,
  SearchCode,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

const activeNavItems = [
  { label: 'Dashboard', to: '/dashboard', icon: LayoutDashboard },
  { label: 'Repositories', to: '/repositories', icon: FolderGit2 },
];

const upcomingNavItems = [
  { label: 'File Explorer', icon: SearchCode },
  { label: 'Dependency Graph', icon: GitBranch },
  { label: 'Technical Notes', icon: NotebookPen },
];

/**
 * Shared dark-navy sidebar + light main workspace layout for all authenticated pages.
 * Includes a responsive mobile navigation drawer and user logout action.
 */
export default function AppShell({ children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleLogout = () => {
    setMobileMenuOpen(false);
    logout();
    navigate('/login', { replace: true });
  };

  const renderSidebarContent = () => (
    <div className="flex h-full flex-col bg-sidebar text-slate-200">
      <div className="flex items-center justify-between border-b border-sidebar-border px-6 py-5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600 font-bold text-white">
            R
          </div>
          <div>
            <p className="text-sm font-semibold leading-none text-white">RepoLens</p>
            <p className="mt-1 text-xs text-slate-400">Code Intelligence</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Close navigation menu"
          className="rounded-lg p-1 text-slate-400 hover:bg-sidebar-hover hover:text-white md:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 space-y-1 px-3 py-4" aria-label="Primary navigation">
        {activeNavItems.map(({ label, to, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            onClick={() => setMobileMenuOpen(false)}
            className={({ isActive }) =>
              `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                isActive
                  ? 'bg-brand-600/20 text-white'
                  : 'text-slate-300 hover:bg-sidebar-hover hover:text-white'
              }`
            }
          >
            <Icon className="h-4 w-4 shrink-0" />
            <span>{label}</span>
          </NavLink>
        ))}

        <div className="pt-4">
          <p className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Upcoming
          </p>
          {upcomingNavItems.map(({ label, icon: Icon }) => (
            <div
              key={label}
              className="flex cursor-default items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-slate-500"
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{label}</span>
              <span className="ml-auto rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-400">
                Soon
              </span>
            </div>
          ))}
        </div>
      </nav>

      <div className="border-t border-sidebar-border p-4">
        <div className="mb-3 truncate">
          <p className="truncate text-sm font-medium text-white">{user?.name || 'Developer'}</p>
          <p className="truncate text-xs text-slate-400">{user?.email}</p>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-700 px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:bg-sidebar-hover hover:text-white"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign out
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      {/* Desktop persistent sidebar */}
      <aside className="hidden w-64 shrink-0 md:block">{renderSidebarContent()}</aside>

      {/* Mobile slide-over drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 flex md:hidden">
          <div
            className="fixed inset-0 bg-slate-900/60"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-50 w-64 max-w-[80vw] shadow-xl">
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Main area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Compact mobile top header */}
        <header className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 md:hidden">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="text-sm font-semibold text-slate-900">RepoLens</span>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign out
          </button>
        </header>

        <main className="flex-1 p-5 sm:p-6 md:p-10">{children}</main>
      </div>
    </div>
  );
}
