import { AlertCircle, Moon, Shield, Sun } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useTheme } from '../../contexts/ThemeContext';
import { useDatabaseStatus } from '../../hooks/useDatabaseStatus';

export function AuthLayout({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
}) {
  const { dbHealth } = useDatabaseStatus();
  const { resolvedTheme, toggleTheme } = useTheme();

  return (
    <div className="relative min-h-screen bg-[#0B1528] dark:bg-slate-950 flex flex-col items-center justify-center px-4 py-10">
      <button
        type="button"
        onClick={toggleTheme}
        aria-label={resolvedTheme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
        title={resolvedTheme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
        className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-lg border border-slate-700 bg-slate-900/70 text-slate-300 transition-colors hover:bg-slate-800 hover:text-white"
      >
        {resolvedTheme === 'dark' ? (
          <Sun className="h-4 w-4 text-amber-400" aria-hidden="true" />
        ) : (
          <Moon className="h-4 w-4" aria-hidden="true" />
        )}
      </button>

      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-col items-center text-center">
          <Link to="/" className="inline-flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-600 text-white">
              <Shield className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="text-left">
              <div className="font-display text-xl font-bold tracking-tight text-white">
                SecureDesk
              </div>
              <div className="text-xs text-slate-400">IT Management Platform</div>
            </div>
          </Link>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 p-6 sm:p-7 shadow-xl space-y-5">
          <div>
            <h1 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
              {title}
            </h1>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>
          </div>

          {!dbHealth?.connected ? (
            <div className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 dark:border-amber-900/60 dark:bg-amber-950/40 px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200">
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400"
                aria-hidden="true"
              />
              <span>
                PostgreSQL (<span className="font-mono">DATABASE_URL</span>) is not configured yet.
                Live sign-in activates once the database is connected.
              </span>
            </div>
          ) : null}

          {children}
        </div>

        <div className="text-center text-xs text-slate-400">
          <Link to="/" className="hover:text-white underline-offset-4 hover:underline">
            Return to SecureDesk Dashboard Preview
          </Link>
        </div>
      </div>
    </div>
  );
}
