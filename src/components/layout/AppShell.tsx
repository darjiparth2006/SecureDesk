import { AlertCircle, CheckCircle2, Database } from 'lucide-react';
import { useState } from 'react';
import { Link, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { useDatabaseStatus } from '../../hooks/useDatabaseStatus';
import { useToast } from '../ui';
import { Sidebar } from './Sidebar';
import { TopNav } from './TopNav';

export interface AppOutletContext {
  dbHealth: ReturnType<typeof useDatabaseStatus>['dbHealth'];
  apiHealth: ReturnType<typeof useDatabaseStatus>['apiHealth'];
  dbLoading: boolean;
  refreshDbStatus: () => Promise<void>;
}

export function AppShell() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { apiHealth, dbHealth, loading: dbLoading, refresh } = useDatabaseStatus();
  const { isAuthenticated, user, logout } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const handleAuthAction = async () => {
    if (isAuthenticated) {
      await logout();
      showToast({
        title: 'Signed out',
        description: 'Your session token has been revoked.',
        tone: 'info',
      });
      navigate('/login');
      return;
    }
    navigate('/login');
  };

  return (
    <div className="flex min-h-screen bg-[#F4F6F9] text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <Sidebar
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
        isAuthenticated={isAuthenticated}
        user={user}
        onAuthAction={() => void handleAuthAction()}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <TopNav
          onOpenMobileMenu={() => setMobileOpen(true)}
          dbHealth={dbHealth}
          isAuthenticated={isAuthenticated}
          user={user}
          onAuthAction={() => void handleAuthAction()}
        />

        {/* Honest Database & Demo Data Status Banner */}
        <div className="border-b border-slate-200 bg-white/80 dark:border-slate-800 dark:bg-slate-900/80 px-4 py-2 sm:px-6">
          <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 text-slate-600 dark:text-slate-400">
              {dbHealth?.connected ? (
                <CheckCircle2
                  className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0"
                  aria-hidden="true"
                />
              ) : (
                <AlertCircle
                  className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400 shrink-0"
                  aria-hidden="true"
                />
              )}
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                {dbHealth?.connected ? 'PostgreSQL Connected' : 'DEMO DATA Preview'}
              </span>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                ·
              </span>
              <span>
                {dbLoading
                  ? 'Checking backend database status...'
                  : dbHealth?.connected
                    ? isAuthenticated
                      ? `Signed in as ${user?.fullName} (${user?.roleName}).`
                      : 'Database connected. Sign in to access protected live records.'
                    : 'PostgreSQL DATABASE_URL is not configured. Displaying sample preview records only.'}
              </span>
            </div>
            <div className="flex items-center gap-4">
              {!isAuthenticated ? (
                <Link
                  to="/login"
                  className="font-medium text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300 whitespace-nowrap"
                >
                  Sign In
                </Link>
              ) : null}
              <Link
                to="/settings"
                className="inline-flex items-center gap-1.5 font-medium text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300 whitespace-nowrap"
              >
                <Database className="h-3.5 w-3.5" aria-hidden="true" />
                Database Status
              </Link>
            </div>
          </div>
        </div>

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-[1440px]">
            <Outlet
              context={
                {
                  dbHealth,
                  apiHealth,
                  dbLoading,
                  refreshDbStatus: refresh,
                } satisfies AppOutletContext
              }
            />
          </div>
        </main>
      </div>
    </div>
  );
}
