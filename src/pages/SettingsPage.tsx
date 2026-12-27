import {
  AlertCircle,
  CheckCircle2,
  Database,
  Monitor,
  Moon,
  RefreshCw,
  Server,
  Sun,
} from 'lucide-react';
import { useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import type { AppOutletContext } from '../components/layout/AppShell';
import { SlaManagementSection } from '../components/settings/SlaManagementSection';
import { useTheme, type ThemeMode } from '../contexts/ThemeContext';
import { DEMO_ADMIN_USER, DEMO_ORGANIZATION } from '../data/demoData';
import { probeDatabaseEndpoint } from '../services/api';

const THEME_OPTIONS: Array<{
  value: ThemeMode;
  label: string;
  description: string;
  icon: typeof Sun;
}> = [
  {
    value: 'light',
    label: 'Light',
    description: 'High-clarity daytime workspace',
    icon: Sun,
  },
  {
    value: 'dark',
    label: 'Dark',
    description: 'Low-glare slate surface for dim environments',
    icon: Moon,
  },
  {
    value: 'system',
    label: 'System',
    description: 'Match your operating system setting',
    icon: Monitor,
  },
];

export function SettingsPage() {
  const { apiHealth, dbHealth, dbLoading, refreshDbStatus } =
    useOutletContext<AppOutletContext>();
  const { theme, resolvedTheme, setTheme } = useTheme();

  const [probeResult, setProbeResult] = useState<{
    endpoint: string;
    status: number;
    code?: string;
    message: string;
  } | null>(null);
  const [probing, setProbing] = useState(false);

  const handleTestEndpoint = async (endpoint: string) => {
    setProbing(true);
    await refreshDbStatus();
    const result = await probeDatabaseEndpoint(endpoint);
    setProbeResult({ endpoint, ...result });
    setProbing(false);
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
          Workspace &amp; System Settings
        </h2>
        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
          Appearance preferences, PostgreSQL connectivity verification, SLA targets, and organization profile
        </p>
      </div>

      {/* Appearance & Theme */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4 dark:border-slate-800">
          <div>
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              Appearance &amp; Theme
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Choose Light, Dark, or follow your system preference (currently{' '}
              <span className="font-medium text-slate-700 dark:text-slate-200">
                {resolvedTheme === 'dark' ? 'Dark' : 'Light'}
              </span>
              ).
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3" role="radiogroup" aria-label="Theme preference">
          {THEME_OPTIONS.map((option) => {
            const Icon = option.icon;
            const active = theme === option.value;
            return (
              <button
                key={option.value}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setTheme(option.value)}
                className={`flex items-start gap-3 rounded-lg border p-3.5 text-left transition-colors ${
                  active
                    ? 'border-blue-600 bg-blue-50/60 dark:border-blue-500 dark:bg-blue-950/35'
                    : 'border-slate-200 bg-slate-50/50 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-800/40 dark:hover:border-slate-700 dark:hover:bg-slate-800/70'
                }`}
              >
                <span
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${
                    active
                      ? 'border-blue-200 bg-blue-600 text-white dark:border-blue-500 dark:bg-blue-600'
                      : 'border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <span
                    className={`block text-xs font-semibold ${
                      active
                        ? 'text-blue-900 dark:text-blue-200'
                        : 'text-slate-900 dark:text-slate-100'
                    }`}
                  >
                    {option.label}
                  </span>
                  <span className="mt-0.5 block text-[11px] text-slate-500 dark:text-slate-400">
                    {option.description}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Live Backend & PostgreSQL Diagnostics */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
              <Database className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                PostgreSQL &amp; Prisma ORM Status
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Live verification via <span className="font-mono">GET /api/health</span> and{' '}
                <span className="font-mono">GET /api/db/health</span>
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={dbLoading || probing}
            onClick={() => void handleTestEndpoint('/api/tickets')}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-700 disabled:opacity-60 whitespace-nowrap"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${dbLoading || probing ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            Verify Backend &amp; Database
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 space-y-2 dark:border-slate-800 dark:bg-slate-800/50">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-600 dark:text-slate-300">Express API Server</span>
              {apiHealth?.status === 'ok' ? (
                <span className="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Operational
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 font-medium text-amber-700 dark:text-amber-400">
                  <Server className="h-3.5 w-3.5" />
                  Checking
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Service: {apiHealth?.service ?? 'SecureDesk API'} · Environment:{' '}
              {apiHealth?.environment ?? 'development'}
            </p>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 space-y-2 dark:border-slate-800 dark:bg-slate-800/50">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-600 dark:text-slate-300">PostgreSQL Database</span>
              {dbHealth?.connected ? (
                <span className="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Connected
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 font-medium text-amber-700 dark:text-amber-400">
                  <AlertCircle className="h-3.5 w-3.5" />
                  Not Configured
                </span>
              )}
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300">{dbHealth?.message ?? 'Checking...'}</p>
          </div>
        </div>

        {probeResult ? (
          <div className="rounded-lg border border-slate-200 bg-slate-900 p-4 text-xs text-slate-200 font-mono space-y-1 dark:border-slate-700 dark:bg-slate-950">
            <p className="text-slate-400">
              Probed GET {probeResult.endpoint} → HTTP {probeResult.status}
              {probeResult.code ? ` (${probeResult.code})` : ''}
            </p>
            <p>{probeResult.message}</p>
          </div>
        ) : null}
      </section>

      {/* SLA Policies & Compliance */}
      <SlaManagementSection isDbConnected={Boolean(dbHealth?.connected)} />

      {/* Organization Information + Profile Settings */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="border-b border-slate-100 pb-3 dark:border-slate-800">
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              Organization Information
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Tenant metadata preview (DEMO DATA · Read-only in Phase 1)
            </p>
          </div>

          <dl className="divide-y divide-slate-100 text-xs dark:divide-slate-800">
            <div className="flex items-center justify-between py-2.5 gap-4">
              <dt className="text-slate-500 dark:text-slate-400">Organization Name</dt>
              <dd className="font-medium text-slate-900 text-right dark:text-slate-100">{DEMO_ORGANIZATION.name}</dd>
            </div>
            <div className="flex items-center justify-between py-2.5 gap-4">
              <dt className="text-slate-500 dark:text-slate-400">Primary Domain</dt>
              <dd className="font-mono text-slate-800 dark:text-slate-200">{DEMO_ORGANIZATION.domain}</dd>
            </div>
            <div className="flex items-center justify-between py-2.5 gap-4">
              <dt className="text-slate-500 dark:text-slate-400">Support Desk Email</dt>
              <dd className="text-slate-800 dark:text-slate-200">{DEMO_ORGANIZATION.supportEmail}</dd>
            </div>
            <div className="flex items-center justify-between py-2.5 gap-4">
              <dt className="text-slate-500 dark:text-slate-400">Timezone</dt>
              <dd className="text-slate-800 dark:text-slate-200">{DEMO_ORGANIZATION.timezone}</dd>
            </div>
            <div className="flex items-center justify-between py-2.5 gap-4">
              <dt className="text-slate-500 dark:text-slate-400">SLA Policy</dt>
              <dd className="text-slate-700 text-right dark:text-slate-300">{DEMO_ORGANIZATION.slaPolicy}</dd>
            </div>
          </dl>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="border-b border-slate-100 pb-3 dark:border-slate-800">
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              Profile &amp; Notification Preferences
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Editable preferences activate alongside Authentication &amp; PostgreSQL persistence in Phase 2
            </p>
          </div>

          <dl className="divide-y divide-slate-100 text-xs dark:divide-slate-800">
            <div className="flex items-center justify-between py-2.5 gap-4">
              <dt className="text-slate-500 dark:text-slate-400">Operator Name</dt>
              <dd className="font-medium text-slate-900 dark:text-slate-100">{DEMO_ADMIN_USER.fullName}</dd>
            </div>
            <div className="flex items-center justify-between py-2.5 gap-4">
              <dt className="text-slate-500 dark:text-slate-400">Corporate Email</dt>
              <dd className="text-slate-800 dark:text-slate-200">{DEMO_ADMIN_USER.email}</dd>
            </div>
            <div className="flex items-center justify-between py-2.5 gap-4">
              <dt className="text-slate-500 dark:text-slate-400">Assigned Role</dt>
              <dd className="text-slate-800 dark:text-slate-200">{DEMO_ADMIN_USER.role}</dd>
            </div>
            <div className="flex items-center justify-between py-2.5 gap-4">
              <dt className="text-slate-500 dark:text-slate-400">Critical Ticket Alerts</dt>
              <dd className="text-slate-700 dark:text-slate-300">Email + In-App (Phase 2)</dd>
            </div>
            <div className="flex items-center justify-between py-2.5 gap-4">
              <dt className="text-slate-500 dark:text-slate-400">Warranty Expiry Digest</dt>
              <dd className="text-slate-700 dark:text-slate-300">Weekly Summary (Phase 2)</dd>
            </div>
          </dl>
        </section>
      </div>
    </div>
  );
}
