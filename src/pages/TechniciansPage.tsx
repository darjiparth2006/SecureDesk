import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeftRight, Search, SlidersHorizontal, Wrench } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { Avatar } from '../components/common/Avatar';
import { EmptyState } from '../components/common/EmptyState';
import type { AppOutletContext } from '../components/layout/AppShell';
import { ReassignQueueModal } from '../components/technicians/ReassignQueueModal';
import { TechnicianDetailModal } from '../components/technicians/TechnicianDetailModal';
import { TechnicianSettingsModal } from '../components/technicians/TechnicianSettingsModal';
import { Badge, Button, Skeleton } from '../components/ui';
import { useAuth } from '../contexts/AuthContext';
import { DEMO_TECHNICIANS } from '../data/demoData';
import {
  fetchTechniciansApi,
  type ApiTechnicianRecord,
  type WorkloadStatus,
} from '../services/techniciansApi';

const WORKLOAD_BADGE: Record<
  WorkloadStatus,
  { label: string; tone: 'green' | 'blue' | 'amber' | 'neutral'; fill: string }
> = {
  AVAILABLE: { label: 'Available', tone: 'green', fill: '#059669' },
  BUSY: { label: 'Busy', tone: 'blue', fill: '#2563EB' },
  OVERLOADED: { label: 'Overloaded', tone: 'amber', fill: '#D97706' },
  UNAVAILABLE: { label: 'Away', tone: 'neutral', fill: '#94A3B8' },
};

function deriveDemoTechnicians(): ApiTechnicianRecord[] {
  return DEMO_TECHNICIANS.map((t) => {
    const pct = Math.min(100, Math.round((t.activeTickets / Math.max(1, t.maxCapacity)) * 100));
    const workloadStatus: WorkloadStatus =
      pct >= 85 ? 'OVERLOADED' : pct >= 60 ? 'BUSY' : 'AVAILABLE';
    return {
      id: t.id,
      employeeCode: t.employeeCode,
      fullName: t.fullName,
      email: t.email,
      jobTitle: t.roleTitle,
      location: 'New York HQ · Hybrid',
      isAvailable: true,
      maxActiveTickets: t.maxCapacity,
      department: { id: 'demo-it', name: 'IT Operations', code: 'ITO' },
      role: { code: 'TECHNICIAN', name: 'Technician' },
      skills: t.skills.map((name, i) => ({
        id: `${t.id}-sk-${i}`,
        skillName: name,
        proficiency: i === 0 ? 'EXPERT' : i === 1 ? 'ADVANCED' : 'INTERMEDIATE',
        yearsOfExp: 2 + (i % 4),
      })),
      activeTickets: t.activeTickets,
      resolvedTickets: t.resolvedTickets,
      avgResolutionHours: t.avgResolutionHours,
      utilizationPct: pct,
      workloadStatus,
    };
  });
}

export function TechniciansPage() {
  const { dbHealth } = useOutletContext<AppOutletContext>();
  const { token, user, isAuthenticated, hasRole } = useAuth();
  const queryClient = useQueryClient();

  const isLiveMode = Boolean(dbHealth?.connected && isAuthenticated && token);
  const isAdmin = isLiveMode ? hasRole('ADMIN') : true;

  const [search, setSearch] = useState('');
  const [workloadFilter, setWorkloadFilter] = useState<'ALL' | WorkloadStatus>('ALL');
  const [detailTech, setDetailTech] = useState<ApiTechnicianRecord | null>(null);
  const [settingsTech, setSettingsTech] = useState<ApiTechnicianRecord | null>(null);
  const [reassignTech, setReassignTech] = useState<ApiTechnicianRecord | null>(null);

  const demoTechs = useMemo(() => deriveDemoTechnicians(), []);

  const techsQuery = useQuery({
    queryKey: ['technicians', 'list'],
    queryFn: async () => {
      const result = await fetchTechniciansApi(token);
      if (!result.ok) throw new Error(result.message);
      return result.data;
    },
    enabled: isLiveMode,
  });

  const allTechs = isLiveMode ? (techsQuery.data ?? []) : demoTechs;

  const filteredTechs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allTechs.filter((tech) => {
      if (workloadFilter !== 'ALL' && tech.workloadStatus !== workloadFilter) return false;
      if (!q) return true;
      return (
        tech.fullName.toLowerCase().includes(q) ||
        tech.employeeCode.toLowerCase().includes(q) ||
        (tech.jobTitle ?? '').toLowerCase().includes(q) ||
        tech.skills.some((skill) => skill.skillName.toLowerCase().includes(q))
      );
    });
  }, [allTechs, search, workloadFilter]);

  const stats = useMemo(() => {
    const totalActive = allTechs.reduce((sum, t) => sum + t.activeTickets, 0);
    const totalCapacity = allTechs.reduce((sum, t) => sum + t.maxActiveTickets, 0);
    return {
      total: allTechs.length,
      available: allTechs.filter((t) => t.isAvailable).length,
      overloaded: allTechs.filter((t) => t.workloadStatus === 'OVERLOADED').length,
      queueLoad: `${totalActive} / ${totalCapacity}`,
    };
  }, [allTechs]);

  const canEditTech = (tech: ApiTechnicianRecord) =>
    !isLiveMode || hasRole('ADMIN') || user?.id === tech.id;

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['technicians'] });
    queryClient.invalidateQueries({ queryKey: ['tickets'] });
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">IT Technicians</h2>
        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
          {isLiveMode
            ? `Live PostgreSQL roster · ${allTechs.length} support specialists`
            : `Support specialists, technical skills, and active ticket capacity · ${filteredTechs.length} of ${allTechs.length} specialists (DEMO DATA)`}
        </p>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3.5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Specialists</p>
          <p className="mt-1 font-display text-xl font-semibold text-slate-900 tabular-nums dark:text-slate-100">
            {stats.total}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3.5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Available</p>
          <p className="mt-1 font-display text-xl font-semibold text-emerald-700 tabular-nums dark:text-emerald-400">
            {stats.available}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3.5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Team Queue Load</p>
          <p className="mt-1 font-display text-xl font-semibold text-blue-700 tabular-nums dark:text-blue-400">
            {stats.queueLoad}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3.5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">High / Overloaded</p>
          <p className="mt-1 font-display text-xl font-semibold text-amber-700 tabular-nums dark:text-amber-400">
            {stats.overloaded}
          </p>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative max-w-md flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-500"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search technicians by name, role, or skill..."
              aria-label="Search technicians"
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/15 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-blue-500 dark:focus:bg-slate-800"
            />
          </div>

          <div className="flex items-center gap-2.5">
            <select
              value={workloadFilter}
              onChange={(e) => setWorkloadFilter(e.target.value as 'ALL' | WorkloadStatus)}
              aria-label="Filter by workload status"
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:focus:border-blue-500"
            >
              <option value="ALL">All Workloads</option>
              <option value="AVAILABLE">Available</option>
              <option value="BUSY">Busy</option>
              <option value="OVERLOADED">Overloaded</option>
              <option value="UNAVAILABLE">Away</option>
            </select>
            {(search || workloadFilter !== 'ALL') ? (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setWorkloadFilter('ALL');
                }}
                className="rounded-lg px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-100"
              >
                Reset
              </button>
            ) : null}
          </div>
        </div>
      </div>

      {isLiveMode && techsQuery.isLoading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Skeleton className="h-52 rounded-xl" />
          <Skeleton className="h-52 rounded-xl" />
        </div>
      ) : isLiveMode && techsQuery.isError ? (
        <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-center text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
          {(techsQuery.error as Error).message}
        </div>
      ) : filteredTechs.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <EmptyState
            icon={Wrench}
            title="No technicians match your query"
            description="Try searching a different skill area or clear your filter."
            actionLabel="Clear Filters"
            onAction={() => {
              setSearch('');
              setWorkloadFilter('ALL');
            }}
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filteredTechs.map((tech) => {
            const badge = WORKLOAD_BADGE[tech.workloadStatus] ?? WORKLOAD_BADGE.AVAILABLE;

            return (
              <div
                key={tech.id}
                onClick={() => setDetailTech(tech)}
                className="cursor-pointer space-y-4 rounded-xl border border-slate-200 bg-white p-5 transition-colors hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <Avatar name={tech.fullName} size="md" />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="truncate font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {tech.fullName}
                        </h3>
                        <Badge tone={badge.tone}>{badge.label}</Badge>
                      </div>
                      <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                        {tech.jobTitle || tech.role.name}
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
                    {tech.employeeCode}
                  </span>
                </div>

                <div className="text-xs text-slate-600 dark:text-slate-300">
                  <span className="font-medium text-slate-500 dark:text-slate-400">Skills: </span>
                  <span>
                    {tech.skills.length > 0
                      ? tech.skills.map((s) => s.skillName).join(' · ')
                      : 'No skills listed'}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-3 border-t border-slate-100 pt-3.5 text-xs dark:border-slate-800">
                  <div>
                    <p className="text-slate-500 dark:text-slate-400">Active Tickets</p>
                    <p className="mt-0.5 font-display text-base font-semibold text-slate-900 tabular-nums dark:text-slate-100">
                      {tech.activeTickets}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500 dark:text-slate-400">Resolved</p>
                    <p className="mt-0.5 font-display text-base font-semibold text-emerald-700 tabular-nums dark:text-emerald-400">
                      {tech.resolvedTickets}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500 dark:text-slate-400">Avg Resolution</p>
                    <p className="mt-0.5 font-display text-base font-semibold text-slate-900 tabular-nums dark:text-slate-100">
                      {tech.avgResolutionHours}h
                    </p>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-500 dark:text-slate-400">Current Workload</span>
                    <span className="font-mono font-semibold text-slate-700 tabular-nums dark:text-slate-200">
                      {tech.activeTickets} / {tech.maxActiveTickets} ({tech.utilizationPct}%)
                    </span>
                  </div>
                  <svg
                    viewBox="0 0 100 4"
                    preserveAspectRatio="none"
                    className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"
                    role="progressbar"
                    aria-valuenow={tech.utilizationPct}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label={`${tech.fullName} workload utilization`}
                  >
                    <rect
                      x="0"
                      y="0"
                      width={tech.utilizationPct}
                      height="4"
                      rx="2"
                      fill={badge.fill}
                    />
                  </svg>
                </div>

                <div
                  className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-3 dark:border-slate-800"
                  onClick={(e) => e.stopPropagation()}
                >
                  {canEditTech(tech) ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setSettingsTech(tech)}
                    >
                      <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                      Skills &amp; Capacity
                    </Button>
                  ) : null}
                  {isAdmin && tech.activeTickets > 0 ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setReassignTech(tech)}
                    >
                      <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
                      Reassign
                    </Button>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <TechnicianDetailModal
        isOpen={Boolean(detailTech)}
        onClose={() => setDetailTech(null)}
        technician={detailTech}
        isLiveMode={isLiveMode}
        canEdit={detailTech ? canEditTech(detailTech) : false}
        canReassign={isAdmin}
        token={token}
        onEditSettings={(t) => {
          setDetailTech(null);
          setSettingsTech(t);
        }}
        onReassignQueue={(t) => {
          setDetailTech(null);
          setReassignTech(t);
        }}
      />

      <TechnicianSettingsModal
        isOpen={Boolean(settingsTech)}
        onClose={() => setSettingsTech(null)}
        technician={settingsTech}
        isLiveMode={isLiveMode}
        isAdmin={isAdmin}
        token={token}
        onSuccess={refresh}
      />

      <ReassignQueueModal
        isOpen={Boolean(reassignTech)}
        onClose={() => setReassignTech(null)}
        sourceTechnician={reassignTech}
        allTechnicians={allTechs}
        isLiveMode={isLiveMode}
        token={token}
        onSuccess={refresh}
      />
    </div>
  );
}
