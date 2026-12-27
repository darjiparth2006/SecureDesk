import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  ChevronLeft,
  ChevronRight,
  Download,
  FileJson,
  Search,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { EmptyState } from '../components/common/EmptyState';
import type { AppOutletContext } from '../components/layout/AppShell';
import { Button, Skeleton, useToast } from '../components/ui';
import { useAuth } from '../contexts/AuthContext';
import { DEMO_ACTIVITY_LOGS } from '../data/demoData';
import { downloadServerAuditExportApi, fetchAuditLogsApi } from '../services/activityApi';
import { downloadCsvRows, downloadJsonFile } from '../utils/export';
import { formatDateTime } from '../utils/formatters';

const ACTION_LABELS: Record<string, string> = {
  USER_LOGIN: 'User Login',
  USER_LOGOUT: 'User Logout',
  USER_CREATED: 'User Created',
  USER_UPDATED: 'User Updated',
  TICKET_CREATED: 'Ticket Created',
  TICKET_ASSIGNED: 'Ticket Assigned',
  STATUS_CHANGED: 'Status Changed',
  COMMENT_ADDED: 'Comment Added',
  ATTACHMENT_UPLOADED: 'Attachment Uploaded',
  ASSET_REGISTERED: 'Asset Registered',
  ASSET_UPDATED: 'Asset Updated',
  ASSET_ASSIGNED: 'Asset Assigned',
  ASSET_RETURNED: 'Asset Returned',
  SETTINGS_UPDATED: 'Settings Updated',
};

export function ActivityLogsPage() {
  const { dbHealth } = useOutletContext<AppOutletContext>();
  const { token, isAuthenticated } = useAuth();
  const { showToast } = useToast();
  const isLiveMode = Boolean(dbHealth?.connected && isAuthenticated && token);

  const [search, setSearch] = useState('');
  const [actionFilter, setActionFilter] = useState('ALL');
  const [entityFilter, setEntityFilter] = useState('ALL');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [page, setPage] = useState(1);
  const [exporting, setExporting] = useState<'csv' | 'json' | null>(null);

  const filterQueryString = useMemo(() => {
    const params = new URLSearchParams();
    if (search.trim()) params.set('search', search.trim());
    if (actionFilter !== 'ALL') params.set('action', actionFilter);
    if (entityFilter !== 'ALL') params.set('entityType', entityFilter);
    if (fromDate) params.set('fromDate', fromDate);
    if (toDate) params.set('toDate', toDate);
    return params.toString() ? `?${params.toString()}` : '';
  }, [search, actionFilter, entityFilter, fromDate, toDate]);

  const listQueryString = useMemo(() => {
    const sep = filterQueryString ? '&' : '?';
    return `${filterQueryString}${sep}page=${page}&limit=25`;
  }, [filterQueryString, page]);

  const logsQuery = useQuery({
    queryKey: ['activity', 'list', listQueryString],
    queryFn: async () => {
      const result = await fetchAuditLogsApi(token, listQueryString);
      if (!result.ok) throw new Error(result.message);
      return { items: result.data, pagination: result.pagination };
    },
    enabled: isLiveMode,
  });

  const rows = useMemo(() => {
    if (isLiveMode) {
      return (logsQuery.data?.items ?? []).map((log) => ({
        id: log.id,
        actorName: log.actor?.fullName ?? 'System',
        actorRole: log.actor?.roleName ?? 'Automated',
        action: log.action,
        summary: log.details,
        relatedRecordId: log.entityLabel,
        relatedRecordType: log.entityType,
        ipAddress: log.ipAddress,
        createdAt: log.createdAt,
      }));
    }

    const q = search.trim().toLowerCase();
    return DEMO_ACTIVITY_LOGS.filter((log) => {
      if (actionFilter !== 'ALL' && log.action !== actionFilter) return false;
      if (entityFilter !== 'ALL' && log.relatedRecordType !== entityFilter) return false;
      if (fromDate && log.createdAt.slice(0, 10) < fromDate) return false;
      if (toDate && log.createdAt.slice(0, 10) > toDate) return false;
      if (!q) return true;
      return (
        log.actorName.toLowerCase().includes(q) ||
        log.summary.toLowerCase().includes(q) ||
        log.relatedRecordId.toLowerCase().includes(q)
      );
    }).map((log) => ({
      ...log,
      ipAddress: null as string | null,
    }));
  }, [isLiveMode, logsQuery.data, search, actionFilter, entityFilter, fromDate, toDate]);

  const pagination = isLiveMode ? logsQuery.data?.pagination : null;
  const hasFilters = Boolean(
    search || actionFilter !== 'ALL' || entityFilter !== 'ALL' || fromDate || toDate
  );

  const clearFilters = () => {
    setSearch('');
    setActionFilter('ALL');
    setEntityFilter('ALL');
    setFromDate('');
    setToDate('');
    setPage(1);
  };

  const handleExport = async (format: 'csv' | 'json') => {
    setExporting(format);
    if (isLiveMode) {
      const result = await downloadServerAuditExportApi(token, filterQueryString, format);
      setExporting(null);
      if (!result.ok) {
        showToast({ tone: 'error', title: 'Export Failed', description: result.message });
        return;
      }
      showToast({
        tone: 'success',
        title: 'Audit Trail Exported',
        description: `Downloaded filtered audit logs as ${format.toUpperCase()}.`,
      });
      return;
    }

    if (format === 'csv') {
      downloadCsvRows(
        'securedesk-demo-audit-logs.csv',
        ['Timestamp', 'Actor', 'Role', 'Action', 'Entity Type', 'Record ID', 'Details'],
        rows.map((r) => [
          r.createdAt,
          r.actorName,
          r.actorRole,
          r.action,
          r.relatedRecordType,
          r.relatedRecordId,
          r.summary,
        ])
      );
    } else {
      downloadJsonFile('securedesk-demo-audit-logs.json', rows);
    }
    setExporting(null);
    showToast({
      tone: 'info',
      title: 'Demo Audit Exported',
      description: `Downloaded sample audit entries as ${format.toUpperCase()}.`,
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">Activity Logs</h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {isLiveMode
              ? `Immutable PostgreSQL audit trail · ${pagination?.total ?? rows.length} events`
              : 'Chronological audit trail of ticket and hardware inventory actions · DEMO DATA'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            isLoading={exporting === 'csv'}
            onClick={() => void handleExport('csv')}
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Export CSV
          </Button>
          <Button
            variant="secondary"
            size="sm"
            isLoading={exporting === 'json'}
            onClick={() => void handleExport('json')}
          >
            <FileJson className="h-3.5 w-3.5" aria-hidden="true" />
            JSON
          </Button>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-3">
          <div className="relative max-w-md flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-500"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search by actor, details, or record ID..."
              aria-label="Search activity logs"
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/15 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-blue-500 dark:focus:bg-slate-800"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={actionFilter}
              onChange={(e) => {
                setActionFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by action type"
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:focus:border-blue-500"
            >
              <option value="ALL">All Actions</option>
              {Object.entries(ACTION_LABELS).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>

            <select
              value={entityFilter}
              onChange={(e) => {
                setEntityFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by record type"
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:focus:border-blue-500"
            >
              <option value="ALL">All Entities</option>
              <option value="Ticket">Tickets</option>
              <option value="Asset">Assets</option>
              <option value="SLAConfiguration">SLA Policies</option>
              <option value="User">Users</option>
            </select>

            <input
              type="date"
              value={fromDate}
              onChange={(e) => {
                setFromDate(e.target.value);
                setPage(1);
              }}
              aria-label="From date"
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-700 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:focus:border-blue-500"
            />
            <input
              type="date"
              value={toDate}
              onChange={(e) => {
                setToDate(e.target.value);
                setPage(1);
              }}
              aria-label="To date"
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-700 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:focus:border-blue-500"
            />

            {hasFilters ? (
              <button
                type="button"
                onClick={clearFilters}
                className="rounded-lg px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-100"
              >
                Reset
              </button>
            ) : null}
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden dark:border-slate-800 dark:bg-slate-900">
        {isLiveMode && logsQuery.isLoading ? (
          <div className="space-y-3 p-5">
            <Skeleton className="h-9 w-full" />
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        ) : isLiveMode && logsQuery.isError ? (
          <div className="p-6 text-center text-xs text-red-700 dark:text-red-400">
            {(logsQuery.error as Error).message}
          </div>
        ) : rows.length === 0 ? (
          <EmptyState
            icon={Activity}
            title="No activity records match"
            description="No audit entries match your search or filter criteria."
            actionLabel={hasFilters ? 'Clear Filters' : 'Refresh'}
            onAction={clearFilters}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
                  <th className="py-3 pl-5 pr-3 whitespace-nowrap">User</th>
                  <th className="py-3 px-3 whitespace-nowrap">Action Performed</th>
                  <th className="py-3 px-3">Details</th>
                  <th className="py-3 px-3 whitespace-nowrap">Related Record</th>
                  {isLiveMode ? (
                    <th className="py-3 px-3 whitespace-nowrap">IP Address</th>
                  ) : null}
                  <th className="py-3 pl-3 pr-5 text-right whitespace-nowrap">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs dark:divide-slate-800">
                {rows.map((log) => (
                  <tr key={log.id} className="transition-colors hover:bg-slate-50/90 dark:hover:bg-slate-800/50">
                    <td className="py-3.5 pl-5 pr-3 whitespace-nowrap">
                      <p className="font-medium text-slate-900 dark:text-slate-100">{log.actorName}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">{log.actorRole}</p>
                    </td>
                    <td className="py-3.5 px-3 font-medium text-slate-700 whitespace-nowrap dark:text-slate-200">
                      {ACTION_LABELS[log.action] ?? log.action}
                    </td>
                    <td className="py-3.5 px-3 text-slate-700 max-w-md dark:text-slate-300">{log.summary}</td>
                    <td className="py-3.5 px-3 whitespace-nowrap">
                      {log.relatedRecordType === 'Ticket' ? (
                        <Link
                          to={`/tickets/${log.relatedRecordId}`}
                          className="font-mono font-medium text-blue-700 hover:underline dark:text-blue-400"
                        >
                          {log.relatedRecordId}
                        </Link>
                      ) : log.relatedRecordType === 'Asset' ? (
                        <Link
                          to="/assets"
                          className="font-mono font-medium text-slate-700 hover:underline dark:text-slate-200"
                        >
                          {log.relatedRecordId}
                        </Link>
                      ) : (
                        <span className="font-mono font-medium text-slate-700 dark:text-slate-200">
                          {log.relatedRecordId}
                        </span>
                      )}
                      <span className="ml-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                        · {log.relatedRecordType}
                      </span>
                    </td>
                    {isLiveMode ? (
                      <td className="py-3.5 px-3 font-mono text-[11px] text-slate-500 whitespace-nowrap dark:text-slate-400">
                        {log.ipAddress ?? '—'}
                      </td>
                    ) : null}
                    <td className="py-3.5 pl-3 pr-5 text-right text-slate-500 whitespace-nowrap tabular-nums dark:text-slate-400">
                      {formatDateTime(log.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {pagination && pagination.totalPages > 1 ? (
          <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50/50 px-5 py-3 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-400">
            <span className="tabular-nums">
              Page {pagination.page} of {pagination.totalPages} · {pagination.total} total events
            </span>
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={pagination.page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                Previous
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={pagination.page >= pagination.totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
