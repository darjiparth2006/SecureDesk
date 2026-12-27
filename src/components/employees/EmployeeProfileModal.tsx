import { useQuery } from '@tanstack/react-query';
import {
  Building2,
  Laptop,
  Mail,
  MapPin,
  Pencil,
  Shield,
  Ticket,
  UserX,
} from 'lucide-react';
import { DEMO_ASSETS, DEMO_TICKETS } from '../../data/demoData';
import { fetchEmployeeByIdApi, type ApiEmployeeRecord } from '../../services/employeesApi';
import { Avatar } from '../common/Avatar';
import { Badge, Button, Modal, Skeleton } from '../ui';

const STATUS_META: Record<
  ApiEmployeeRecord['accountStatus'],
  { label: string; tone: 'green' | 'blue' | 'amber' | 'neutral' }
> = {
  ACTIVE: { label: 'Active', tone: 'green' },
  INVITED: { label: 'Invited', tone: 'blue' },
  SUSPENDED: { label: 'Suspended', tone: 'amber' },
  DEACTIVATED: { label: 'Deactivated', tone: 'neutral' },
};

export interface EmployeeProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  employee: ApiEmployeeRecord | null;
  isLiveMode: boolean;
  token: string | null;
  canManage: boolean;
  onEdit: (employee: ApiEmployeeRecord) => void;
  onDeactivate: (employee: ApiEmployeeRecord) => void;
}

export function EmployeeProfileModal({
  isOpen,
  onClose,
  employee,
  isLiveMode,
  token,
  canManage,
  onEdit,
  onDeactivate,
}: EmployeeProfileModalProps) {
  const detailQuery = useQuery({
    queryKey: ['employee-detail', employee?.id],
    queryFn: async () => {
      if (!employee) return null;
      const result = await fetchEmployeeByIdApi(token, employee.id);
      if (!result.ok) {
        throw new Error(result.message);
      }
      return result.data;
    },
    enabled: Boolean(isOpen && isLiveMode && token && employee?.id),
  });

  if (!employee) return null;

  const profile = detailQuery.data ?? employee;
  const statusInfo = STATUS_META[profile.accountStatus] ?? STATUS_META.ACTIVE;

  const demoAssets = !isLiveMode
    ? DEMO_ASSETS.filter(
        (a) =>
          a.assignedEmployeeCode === profile.employeeCode ||
          a.assignedEmployee === profile.fullName
      ).map((a) => ({
        id: a.id,
        assetTag: a.assetTag,
        deviceName: a.deviceName,
        deviceType: a.deviceType,
        status: 'ASSIGNED',
        condition: a.condition,
      }))
    : [];

  const demoTickets = !isLiveMode
    ? DEMO_TICKETS.filter((t) => t.requesterEmail === profile.email).map((t) => ({
        id: t.id,
        ticketNumber: t.ticketNumber,
        subject: t.subject,
        priority: t.priority,
        status: t.status,
        createdAt: t.createdAt,
      }))
    : [];

  const assignedAssets = isLiveMode
    ? profile.assignedAssets
    : profile.assignedAssets.length > 0
      ? profile.assignedAssets
      : demoAssets;

  const requestedTickets = isLiveMode ? (profile.requestedTickets ?? []) : demoTickets;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Employee Profile"
      description={`${profile.employeeCode} · ${isLiveMode ? 'PostgreSQL record' : 'DEMO DATA preview'}`}
      maxWidth="xl"
    >
      <div className="space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-center gap-3.5">
            <Avatar name={profile.fullName} size="lg" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                  {profile.fullName}
                </h3>
                <Badge tone={statusInfo.tone}>{statusInfo.label}</Badge>
              </div>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {profile.jobTitle || 'Staff Member'}
              </p>
              <p className="mt-1 font-mono text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                {profile.employeeCode}
              </p>
            </div>
          </div>

          {canManage ? (
            <div className="flex items-center gap-2">
              <Button variant="secondary" size="sm" onClick={() => onEdit(profile)}>
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                Edit
              </Button>
              {profile.accountStatus !== 'DEACTIVATED' ? (
                <Button variant="danger" size="sm" onClick={() => onDeactivate(profile)}>
                  <UserX className="h-3.5 w-3.5" aria-hidden="true" />
                  Deactivate
                </Button>
              ) : null}
            </div>
          ) : null}
        </div>

        <dl className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-xs sm:grid-cols-2 dark:border-slate-800 dark:bg-slate-800/50">
          <div className="flex items-center gap-2.5 text-slate-700 dark:text-slate-300">
            <Mail className="h-4 w-4 shrink-0 text-slate-400 dark:text-slate-500" aria-hidden="true" />
            <div className="min-w-0">
              <dt className="text-[11px] text-slate-500 dark:text-slate-400">Email</dt>
              <dd className="truncate font-medium text-slate-900 dark:text-slate-100">{profile.email}</dd>
            </div>
          </div>
          <div className="flex items-center gap-2.5 text-slate-700 dark:text-slate-300">
            <Building2 className="h-4 w-4 shrink-0 text-slate-400 dark:text-slate-500" aria-hidden="true" />
            <div className="min-w-0">
              <dt className="text-[11px] text-slate-500 dark:text-slate-400">Department</dt>
              <dd className="truncate font-medium text-slate-900 dark:text-slate-100">
                {profile.department
                  ? `${profile.department.name} (${profile.department.code})`
                  : 'Unassigned'}
              </dd>
            </div>
          </div>
          <div className="flex items-center gap-2.5 text-slate-700 dark:text-slate-300">
            <MapPin className="h-4 w-4 shrink-0 text-slate-400 dark:text-slate-500" aria-hidden="true" />
            <div className="min-w-0">
              <dt className="text-[11px] text-slate-500 dark:text-slate-400">Location</dt>
              <dd className="truncate font-medium text-slate-900 dark:text-slate-100">
                {profile.location || 'Not specified'}
              </dd>
            </div>
          </div>
          <div className="flex items-center gap-2.5 text-slate-700 dark:text-slate-300">
            <Shield className="h-4 w-4 shrink-0 text-slate-400 dark:text-slate-500" aria-hidden="true" />
            <div className="min-w-0">
              <dt className="text-[11px] text-slate-500 dark:text-slate-400">Access Role</dt>
              <dd className="truncate font-medium text-slate-900 dark:text-slate-100">{profile.role.name}</dd>
            </div>
          </div>
        </dl>

        {detailQuery.isLoading ? (
          <div className="space-y-3">
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
          </div>
        ) : null}

        {detailQuery.isError ? (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
          >
            {(detailQuery.error as Error).message}
          </div>
        ) : null}

        <div>
          <div className="mb-2.5 flex items-center justify-between">
            <h4 className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
              <Laptop className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" aria-hidden="true" />
              Assigned Hardware Assets
            </h4>
            <span className="text-[11px] font-medium text-slate-500 tabular-nums dark:text-slate-400">
              {assignedAssets.length} item{assignedAssets.length === 1 ? '' : 's'}
            </span>
          </div>
          {assignedAssets.length === 0 ? (
            <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50/50 px-4 py-5 text-center text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-800/40 dark:text-slate-400">
              No hardware assets are currently assigned to this employee.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
              {assignedAssets.map((asset) => (
                <li
                  key={asset.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-slate-900 dark:text-slate-100">{asset.deviceName}</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      <span className="font-mono tabular-nums">{asset.assetTag}</span> ·{' '}
                      {asset.deviceType}
                    </p>
                  </div>
                  <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                    {asset.condition.replaceAll('_', ' ')}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div>
          <div className="mb-2.5 flex items-center justify-between">
            <h4 className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
              <Ticket className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" aria-hidden="true" />
              Recent Ticket History
            </h4>
            <span className="text-[11px] font-medium text-slate-500 tabular-nums dark:text-slate-400">
              {requestedTickets.length} ticket{requestedTickets.length === 1 ? '' : 's'}
            </span>
          </div>
          {requestedTickets.length === 0 ? (
            <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50/50 px-4 py-5 text-center text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-800/40 dark:text-slate-400">
              No support tickets recorded for this employee yet.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
              {requestedTickets.map((ticket) => (
                <li
                  key={ticket.id}
                  className="flex flex-col gap-1 px-3.5 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-slate-900 dark:text-slate-100">{ticket.subject}</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      <span className="font-mono tabular-nums">{ticket.ticketNumber}</span> ·{' '}
                      {new Date(ticket.createdAt).toLocaleDateString()}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 text-[11px] font-medium text-slate-600 dark:text-slate-400">
                    <span>{ticket.priority}</span>
                    <span aria-hidden="true">·</span>
                    <span className="text-slate-900 dark:text-slate-200">{ticket.status.replaceAll('_', ' ')}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </Modal>
  );
}
