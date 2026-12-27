import { useQuery } from '@tanstack/react-query';
import {
  Archive,
  Calendar,
  History,
  Laptop,
  Pencil,
  RotateCcw,
  Ticket,
  UserPlus,
} from 'lucide-react';
import { DEMO_TICKETS } from '../../data/demoData';
import { fetchAssetByIdApi, type ApiAssetRecord } from '../../services/assetsApi';
import { formatDate, formatDateTime } from '../../utils/formatters';
import { ConditionLabel, WarrantyIndicator } from '../common/StatusDisplay';
import { Badge, Button, Modal, Skeleton } from '../ui';

const STATUS_BADGE: Record<
  ApiAssetRecord['status'],
  { label: string; tone: 'green' | 'blue' | 'amber' | 'neutral' }
> = {
  AVAILABLE: { label: 'Available', tone: 'green' },
  ASSIGNED: { label: 'Assigned', tone: 'blue' },
  UNDER_MAINTENANCE: { label: 'Maintenance', tone: 'amber' },
  RETIRED: { label: 'Retired', tone: 'neutral' },
};

export interface AssetDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  asset: ApiAssetRecord | null;
  isLiveMode: boolean;
  token: string | null;
  canManage: boolean;
  canRetire: boolean;
  onEdit: (asset: ApiAssetRecord) => void;
  onAssign: (asset: ApiAssetRecord) => void;
  onReturn: (asset: ApiAssetRecord) => void;
  onRetire: (asset: ApiAssetRecord) => void;
}

export function AssetDetailModal({
  isOpen,
  onClose,
  asset,
  isLiveMode,
  token,
  canManage,
  canRetire,
  onEdit,
  onAssign,
  onReturn,
  onRetire,
}: AssetDetailModalProps) {
  const detailQuery = useQuery({
    queryKey: ['assets', 'detail', asset?.id],
    queryFn: async () => {
      if (!asset) return null;
      const result = await fetchAssetByIdApi(token, asset.id);
      if (!result.ok) throw new Error(result.message);
      return result.data;
    },
    enabled: Boolean(isOpen && isLiveMode && token && asset?.id),
  });

  if (!asset) return null;
  const current = detailQuery.data ?? asset;
  const statusInfo = STATUS_BADGE[current.status] ?? STATUS_BADGE.AVAILABLE;

  const linkedTickets = isLiveMode
    ? (current.tickets ?? [])
    : DEMO_TICKETS.filter((t) => t.linkedAssetTag === current.assetTag).map((t) => ({
        id: t.id,
        ticketNumber: t.ticketNumber,
        subject: t.subject,
        priority: t.priority,
        status: t.status,
        createdAt: t.createdAt,
      }));

  const assignments = current.assignments ?? [];

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={current.deviceName}
      description={`${current.assetTag} · SN: ${current.serialNumber} (${isLiveMode ? 'PostgreSQL' : 'DEMO DATA'})`}
      maxWidth="xl"
    >
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <Badge tone={statusInfo.tone}>{statusInfo.label}</Badge>
            <WarrantyIndicator status={current.warrantyStatus} />
            <ConditionLabel condition={current.condition} />
          </div>

          {canManage && current.status !== 'RETIRED' ? (
            <div className="flex flex-wrap items-center gap-2">
              {current.assignedTo ? (
                <Button variant="secondary" size="sm" onClick={() => onReturn(current)}>
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  Return
                </Button>
              ) : (
                <Button variant="secondary" size="sm" onClick={() => onAssign(current)}>
                  <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                  Assign
                </Button>
              )}
              <Button variant="secondary" size="sm" onClick={() => onEdit(current)}>
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                Edit
              </Button>
              {canRetire ? (
                <Button variant="danger" size="sm" onClick={() => onRetire(current)}>
                  <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                  Retire
                </Button>
              ) : null}
            </div>
          ) : null}
        </div>

        <dl className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-xs sm:grid-cols-2 dark:border-slate-800 dark:bg-slate-800/50">
          <div className="flex items-start gap-2.5">
            <Laptop className="mt-0.5 h-4 w-4 shrink-0 text-slate-400 dark:text-slate-500" aria-hidden="true" />
            <div>
              <dt className="text-[11px] text-slate-500 dark:text-slate-400">Hardware Specs</dt>
              <dd className="font-medium text-slate-900 dark:text-slate-100">
                {current.manufacturer || '—'} {current.model || ''}
              </dd>
              <dd className="text-[11px] text-slate-500 dark:text-slate-400">{current.deviceType.replaceAll('_', ' ')}</dd>
            </div>
          </div>

          <div className="flex items-start gap-2.5">
            <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-slate-400 dark:text-slate-500" aria-hidden="true" />
            <div>
              <dt className="text-[11px] text-slate-500 dark:text-slate-400">Purchase &amp; Warranty</dt>
              <dd className="font-medium text-slate-900 tabular-nums dark:text-slate-100">
                Purchased {formatDate(current.purchaseDate)}
              </dd>
              <dd className="text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                Warranty ends {current.warrantyExpiresAt ? formatDate(current.warrantyExpiresAt) : 'N/A'}
              </dd>
            </div>
          </div>

          <div className="sm:col-span-2">
            <dt className="text-[11px] text-slate-500 dark:text-slate-400">Current Assignee</dt>
            <dd className="mt-0.5 font-medium text-slate-900 dark:text-slate-100">
              {current.assignedTo
                ? `${current.assignedTo.fullName} (${current.assignedTo.employeeCode})${current.assignedTo.department ? ` · ${current.assignedTo.department.name}` : ''}`
                : 'Unassigned (Available / Shared)'}
            </dd>
          </div>

          {current.notes ? (
            <div className="sm:col-span-2">
              <dt className="text-[11px] text-slate-500 dark:text-slate-400">Notes</dt>
              <dd className="mt-0.5 text-slate-700 dark:text-slate-300">{current.notes}</dd>
            </div>
          ) : null}
        </dl>

        {detailQuery.isLoading ? (
          <div className="space-y-2">
            <Skeleton className="h-5 w-44" />
            <Skeleton className="h-14 w-full" />
          </div>
        ) : null}

        <div>
          <h4 className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
            <History className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" aria-hidden="true" />
            Assignment History
          </h4>
          {assignments.length === 0 ? (
            <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50/50 px-4 py-4 text-center text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-800/40 dark:text-slate-400">
              {isLiveMode
                ? 'No assignment history recorded for this asset yet.'
                : 'Live assignment history is stored in PostgreSQL once connected.'}
            </p>
          ) : (
            <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white text-xs dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
              {assignments.map((row) => (
                <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5">
                  <div>
                    <p className="font-medium text-slate-900 dark:text-slate-100">
                      {row.user.fullName} ({row.user.employeeCode})
                    </p>
                    {row.notes ? <p className="text-[11px] text-slate-500 dark:text-slate-400">{row.notes}</p> : null}
                  </div>
                  <span className="text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                    {formatDateTime(row.assignedAt)}
                    {row.returnedAt ? ` → ${formatDateTime(row.returnedAt)}` : ' · Active'}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div>
          <h4 className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
            <Ticket className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" aria-hidden="true" />
            Linked Support Tickets ({linkedTickets.length})
          </h4>
          {linkedTickets.length === 0 ? (
            <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50/50 px-4 py-4 text-center text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-800/40 dark:text-slate-400">
              No support tickets are linked to this device.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white text-xs dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
              {linkedTickets.map((t) => (
                <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-slate-900 dark:text-slate-100">{t.subject}</p>
                    <p className="font-mono text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                      {t.ticketNumber} · {formatDate(t.createdAt)}
                    </p>
                  </div>
                  <span className="text-[11px] font-medium text-slate-700 dark:text-slate-300">
                    {t.status.replaceAll('_', ' ')}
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
