import { useQuery } from '@tanstack/react-query';
import { ArrowLeftRight, Mail, MapPin, SlidersHorizontal, Ticket } from 'lucide-react';
import { DEMO_TICKETS } from '../../data/demoData';
import {
  fetchTechnicianByIdApi,
  type ApiTechnicianRecord,
} from '../../services/techniciansApi';
import { formatDate } from '../../utils/formatters';
import { Avatar } from '../common/Avatar';
import { Badge, Button, Modal, Skeleton } from '../ui';

const WORKLOAD_BADGE: Record<
  ApiTechnicianRecord['workloadStatus'],
  { label: string; tone: 'green' | 'blue' | 'amber' | 'neutral' }
> = {
  AVAILABLE: { label: 'Available', tone: 'green' },
  BUSY: { label: 'Busy', tone: 'blue' },
  OVERLOADED: { label: 'Overloaded', tone: 'amber' },
  UNAVAILABLE: { label: 'Away', tone: 'neutral' },
};

export interface TechnicianDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  technician: ApiTechnicianRecord | null;
  isLiveMode: boolean;
  canEdit: boolean;
  canReassign: boolean;
  token: string | null;
  onEditSettings: (tech: ApiTechnicianRecord) => void;
  onReassignQueue: (tech: ApiTechnicianRecord) => void;
}

export function TechnicianDetailModal({
  isOpen,
  onClose,
  technician,
  isLiveMode,
  canEdit,
  canReassign,
  token,
  onEditSettings,
  onReassignQueue,
}: TechnicianDetailModalProps) {
  const detailQuery = useQuery({
    queryKey: ['technicians', 'detail', technician?.id],
    queryFn: async () => {
      if (!technician) return null;
      const result = await fetchTechnicianByIdApi(token, technician.id);
      if (!result.ok) throw new Error(result.message);
      return result.data;
    },
    enabled: Boolean(isOpen && isLiveMode && token && technician?.id),
  });

  if (!technician) return null;
  const current = detailQuery.data ?? technician;
  const badge = WORKLOAD_BADGE[current.workloadStatus] ?? WORKLOAD_BADGE.AVAILABLE;

  const activeQueue = isLiveMode
    ? (current.activeQueue ?? [])
    : DEMO_TICKETS.filter(
        (t) =>
          t.assignedTechnician === current.fullName &&
          t.status !== 'RESOLVED' &&
          t.status !== 'CLOSED'
      ).map((t) => ({
        id: t.id,
        ticketNumber: t.ticketNumber,
        subject: t.subject,
        priority: t.priority,
        status: t.status,
        createdAt: t.createdAt,
        updatedAt: t.updatedAt,
      }));

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Technician Profile & Queue"
      description={`${current.employeeCode} · ${isLiveMode ? 'PostgreSQL record' : 'DEMO DATA preview'}`}
      maxWidth="xl"
    >
      <div className="space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-center gap-3.5">
            <Avatar name={current.fullName} size="lg" />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                  {current.fullName}
                </h3>
                <Badge tone={badge.tone}>{badge.label}</Badge>
              </div>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {current.jobTitle || current.role.name}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canEdit ? (
              <Button variant="secondary" size="sm" onClick={() => onEditSettings(current)}>
                <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                Settings &amp; Skills
              </Button>
            ) : null}
            {canReassign && current.activeTickets > 0 ? (
              <Button variant="secondary" size="sm" onClick={() => onReassignQueue(current)}>
                <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
                Reassign Queue
              </Button>
            ) : null}
          </div>
        </div>

        <dl className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-xs sm:grid-cols-2 dark:border-slate-800 dark:bg-slate-800/50">
          <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
            <Mail className="h-4 w-4 shrink-0 text-slate-400 dark:text-slate-500" aria-hidden="true" />
            <span className="truncate">{current.email}</span>
          </div>
          <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
            <MapPin className="h-4 w-4 shrink-0 text-slate-400 dark:text-slate-500" aria-hidden="true" />
            <span className="truncate">{current.location || 'Hybrid / Remote'}</span>
          </div>
        </dl>

        <div className="grid grid-cols-3 gap-3 rounded-xl border border-slate-200 bg-white p-4 text-xs dark:border-slate-800 dark:bg-slate-800/40">
          <div>
            <p className="text-slate-500 dark:text-slate-400">Active / Capacity</p>
            <p className="mt-0.5 font-display text-base font-semibold text-slate-900 tabular-nums dark:text-slate-100">
              {current.activeTickets} / {current.maxActiveTickets}
            </p>
          </div>
          <div>
            <p className="text-slate-500 dark:text-slate-400">Resolved Tickets</p>
            <p className="mt-0.5 font-display text-base font-semibold text-emerald-700 tabular-nums dark:text-emerald-400">
              {current.resolvedTickets}
            </p>
          </div>
          <div>
            <p className="text-slate-500 dark:text-slate-400">Avg Resolution</p>
            <p className="mt-0.5 font-display text-base font-semibold text-slate-900 tabular-nums dark:text-slate-100">
              {current.avgResolutionHours}h
            </p>
          </div>
        </div>

        {detailQuery.isLoading ? (
          <div className="space-y-2">
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-14 w-full" />
          </div>
        ) : null}

        <div>
          <h4 className="mb-2 text-xs font-semibold text-slate-900 dark:text-slate-100">Technical Skills</h4>
          {current.skills.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">No skills recorded yet.</p>
          ) : (
            <div className="flex flex-wrap gap-2 text-xs text-slate-700 dark:text-slate-200">
              {current.skills.map((s) => (
                <span
                  key={s.id}
                  className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 font-medium dark:border-slate-700 dark:bg-slate-800"
                >
                  {s.skillName} · <span className="text-slate-500 dark:text-slate-400">{s.proficiency}</span>
                </span>
              ))}
            </div>
          )}
        </div>

        <div>
          <h4 className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
            <Ticket className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" aria-hidden="true" />
            Active Assigned Queue ({activeQueue.length})
          </h4>
          {activeQueue.length === 0 ? (
            <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50/50 px-4 py-4 text-center text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-800/40 dark:text-slate-400">
              No active tickets currently assigned to this technician.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white text-xs dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
              {activeQueue.map((t) => (
                <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-slate-900 dark:text-slate-100">{t.subject}</p>
                    <p className="font-mono text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                      {t.ticketNumber} · {formatDate(t.createdAt)}
                    </p>
                  </div>
                  <span className="text-[11px] font-medium text-slate-700 dark:text-slate-300">
                    {t.priority} · {t.status.replaceAll('_', ' ')}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </Modal>
  );
}
