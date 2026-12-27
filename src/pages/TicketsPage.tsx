import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  MessageSquare,
  Paperclip,
  Plus,
  Search,
  Ticket,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import { CreateTicketModal } from '../components/common/CreateTicketModal';
import { EmptyState } from '../components/common/EmptyState';
import {
  PriorityIndicator,
  SlaStatusIndicator,
  TicketStatusIndicator,
} from '../components/common/StatusDisplay';
import type { AppOutletContext } from '../components/layout/AppShell';
import { Button, Skeleton } from '../components/ui';
import { useAuth } from '../contexts/AuthContext';
import { DEMO_TECHNICIANS, DEMO_TICKETS } from '../data/demoData';
import {
  fetchTicketMetaOptionsApi,
  fetchTicketsApi,
} from '../services/ticketsApi';
import type { TicketPriority, TicketStatus } from '../types/helpdesk';
import { formatDate } from '../utils/formatters';
import { computeClientSlaStatus } from '../utils/sla';

type SortBy = 'createdAt' | 'updatedAt' | 'priority';

const PRIORITY_RANK: Record<TicketPriority, number> = {
  CRITICAL: 4,
  HIGH: 3,
  MEDIUM: 2,
  LOW: 1,
};

const CATEGORIES = [
  'Hardware Support',
  'Network & VPN',
  'Identity & Access',
  'Software Licensing',
  'Infrastructure',
  'Peripherals',
];

interface NormalizedTicketRow {
  routeId: string;
  id: string;
  ticketNumber: string;
  subject: string;
  category: string;
  requesterName: string;
  priority: TicketPriority;
  assignedTechnician: string | null;
  status: TicketStatus;
  commentCount: number;
  attachmentCount: number;
  createdAt: string;
  updatedAt: string;
  dueAt: string | null;
  resolvedAt: string | null;
  closedAt: string | null;
}

export function TicketsPage() {
  const { dbHealth } = useOutletContext<AppOutletContext>();
  const { token, isAuthenticated, hasRole } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const isLiveMode = Boolean(dbHealth?.connected && isAuthenticated && token);
  const isStaff = !isLiveMode || hasRole('ADMIN', 'TECHNICIAN');

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | TicketStatus>('ALL');
  const [priorityFilter, setPriorityFilter] = useState<'ALL' | TicketPriority>('ALL');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [assigneeFilter, setAssigneeFilter] = useState('ALL');
  const [sortBy, setSortBy] = useState<SortBy>('createdAt');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);
  const [createOpen, setCreateOpen] = useState(false);

  const metaQuery = useQuery({
    queryKey: ['tickets', 'meta'],
    queryFn: async () => {
      const result = await fetchTicketMetaOptionsApi(token);
      if (!result.ok) throw new Error(result.message);
      return result.data;
    },
    enabled: isLiveMode,
  });

  const liveQueryString = useMemo(() => {
    const params = new URLSearchParams();
    if (search.trim()) params.set('search', search.trim());
    if (statusFilter !== 'ALL') params.set('status', statusFilter);
    if (priorityFilter !== 'ALL') params.set('priority', priorityFilter);
    if (categoryFilter !== 'ALL') params.set('category', categoryFilter);
    if (assigneeFilter !== 'ALL') params.set('assigneeId', assigneeFilter);
    params.set('sortBy', sortBy);
    params.set('sortDir', sortDir);
    params.set('page', String(page));
    params.set('limit', '20');
    return `?${params.toString()}`;
  }, [search, statusFilter, priorityFilter, categoryFilter, assigneeFilter, sortBy, sortDir, page]);

  const ticketsQuery = useQuery({
    queryKey: ['tickets', 'list', liveQueryString],
    queryFn: async () => {
      const result = await fetchTicketsApi(token, liveQueryString);
      if (!result.ok) throw new Error(result.message);
      return { items: result.data, pagination: result.pagination };
    },
    enabled: isLiveMode,
  });

  const rows: NormalizedTicketRow[] = useMemo(() => {
    if (isLiveMode) {
      return (ticketsQuery.data?.items ?? []).map((t) => ({
        routeId: t.id,
        id: t.id,
        ticketNumber: t.ticketNumber,
        subject: t.subject,
        category: t.category,
        requesterName: t.requester.fullName,
        priority: t.priority,
        assignedTechnician: t.assignee?.fullName ?? null,
        status: t.status,
        commentCount: t._count?.comments ?? 0,
        attachmentCount: t._count?.attachments ?? 0,
        createdAt: t.createdAt,
        updatedAt: t.updatedAt,
        dueAt: t.dueAt,
        resolvedAt: t.resolvedAt,
        closedAt: t.closedAt,
      }));
    }

    const q = search.trim().toLowerCase();
    const filtered = DEMO_TICKETS.filter((ticket) => {
      if (statusFilter !== 'ALL' && ticket.status !== statusFilter) return false;
      if (priorityFilter !== 'ALL' && ticket.priority !== priorityFilter) return false;
      if (categoryFilter !== 'ALL' && ticket.category !== categoryFilter) return false;
      if (assigneeFilter === 'UNASSIGNED' && ticket.assignedTechnician) return false;
      if (
        assigneeFilter !== 'ALL' &&
        assigneeFilter !== 'UNASSIGNED' &&
        ticket.assignedTechnician !== assigneeFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        ticket.ticketNumber.toLowerCase().includes(q) ||
        ticket.subject.toLowerCase().includes(q) ||
        ticket.requesterName.toLowerCase().includes(q) ||
        ticket.category.toLowerCase().includes(q) ||
        (ticket.assignedTechnician ?? '').toLowerCase().includes(q)
      );
    });

    const sorted = [...filtered].sort((a, b) => {
      let cmp = 0;
      if (sortBy === 'priority') {
        cmp = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
      } else if (sortBy === 'updatedAt') {
        cmp = new Date(a.updatedAt).getTime() - new Date(b.updatedAt).getTime();
      } else {
        cmp = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });

    return sorted.map((t) => ({
      routeId: t.ticketNumber,
      id: t.id,
      ticketNumber: t.ticketNumber,
      subject: t.subject,
      category: t.category,
      requesterName: t.requesterName,
      priority: t.priority,
      assignedTechnician: t.assignedTechnician,
      status: t.status,
      commentCount: t.comments.length,
      attachmentCount: 0,
      createdAt: t.createdAt,
      updatedAt: t.updatedAt,
      dueAt: null,
      resolvedAt: null,
      closedAt: null,
    }));
  }, [
    isLiveMode,
    ticketsQuery.data,
    search,
    statusFilter,
    priorityFilter,
    categoryFilter,
    assigneeFilter,
    sortBy,
    sortDir,
  ]);

  const pagination = isLiveMode ? ticketsQuery.data?.pagination : null;
  const hasFilters = Boolean(
    search ||
      statusFilter !== 'ALL' ||
      priorityFilter !== 'ALL' ||
      categoryFilter !== 'ALL' ||
      assigneeFilter !== 'ALL'
  );

  const toggleSort = (key: SortBy) => {
    setPage(1);
    if (sortBy === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(key);
      setSortDir('desc');
    }
  };

  const clearFilters = () => {
    setSearch('');
    setStatusFilter('ALL');
    setPriorityFilter('ALL');
    setCategoryFilter('ALL');
    setAssigneeFilter('ALL');
    setPage(1);
  };

  const totalLabel = isLiveMode
    ? `${pagination?.total ?? rows.length} ticket${(pagination?.total ?? rows.length) === 1 ? '' : 's'} (PostgreSQL)`
    : `${rows.length} of ${DEMO_TICKETS.length} records (DEMO DATA)`;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">Support Tickets</h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Incident and service request queue · {totalLabel}
          </p>
        </div>
        <Button onClick={() => setCreateOpen(true)}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          Create Ticket
        </Button>
      </div>

      {/* Filter Bar */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-3">
          <div className="relative max-w-lg flex-1">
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
              placeholder="Search by ticket ID, subject, employee, or technician..."
              aria-label="Search tickets"
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/15 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-blue-500 dark:focus:bg-slate-800"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as 'ALL' | TicketStatus);
                setPage(1);
              }}
              aria-label="Filter by status"
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:focus:border-blue-500"
            >
              <option value="ALL">All Statuses</option>
              <option value="OPEN">Open</option>
              <option value="ASSIGNED">Assigned</option>
              <option value="IN_PROGRESS">In Progress</option>
              <option value="PENDING">Pending</option>
              <option value="WAITING">Waiting</option>
              <option value="RESOLVED">Resolved</option>
              <option value="CLOSED">Closed</option>
            </select>

            <select
              value={priorityFilter}
              onChange={(e) => {
                setPriorityFilter(e.target.value as 'ALL' | TicketPriority);
                setPage(1);
              }}
              aria-label="Filter by priority"
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:focus:border-blue-500"
            >
              <option value="ALL">All Priorities</option>
              <option value="CRITICAL">Critical</option>
              <option value="HIGH">High</option>
              <option value="MEDIUM">Medium</option>
              <option value="LOW">Low</option>
            </select>

            <select
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by category"
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:focus:border-blue-500"
            >
              <option value="ALL">All Categories</option>
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            {isStaff ? (
              <select
                value={assigneeFilter}
                onChange={(e) => {
                  setAssigneeFilter(e.target.value);
                  setPage(1);
                }}
                aria-label="Filter by technician"
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:focus:border-blue-500"
              >
                <option value="ALL">All Technicians</option>
                <option value="UNASSIGNED">Unassigned</option>
                {isLiveMode
                  ? (metaQuery.data?.technicians ?? []).map((tech) => (
                      <option key={tech.id} value={tech.id}>
                        {tech.fullName}
                      </option>
                    ))
                  : DEMO_TECHNICIANS.map((tech) => (
                      <option key={tech.id} value={tech.fullName}>
                        {tech.fullName}
                      </option>
                    ))}
              </select>
            ) : null}

            {hasFilters ? (
              <button
                type="button"
                onClick={clearFilters}
                className="rounded-lg px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 whitespace-nowrap dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-100"
              >
                Reset
              </button>
            ) : null}
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        {isLiveMode && ticketsQuery.isLoading ? (
          <div className="space-y-3 p-5">
            <Skeleton className="h-9 w-full" />
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        ) : isLiveMode && ticketsQuery.isError ? (
          <div className="p-6 text-center text-xs text-red-700 dark:text-red-400">
            {(ticketsQuery.error as Error).message}
          </div>
        ) : rows.length === 0 ? (
          <EmptyState
            icon={Ticket}
            title="No matching tickets found"
            description="No support requests match your active search or filter criteria."
            actionLabel={hasFilters ? 'Clear Filters' : 'Create Ticket'}
            onAction={hasFilters ? clearFilters : () => setCreateOpen(true)}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
                  <th className="py-3 pl-5 pr-3 whitespace-nowrap">Ticket ID</th>
                  <th className="py-3 px-3">Subject</th>
                  <th className="py-3 px-3 whitespace-nowrap">Category</th>
                  <th className="py-3 px-3 whitespace-nowrap">Employee</th>
                  <th className="py-3 px-3 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => toggleSort('priority')}
                      className="inline-flex items-center gap-1 hover:text-slate-800 dark:hover:text-slate-200"
                    >
                      Priority
                      <ArrowUpDown className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </th>
                  <th className="py-3 px-3 whitespace-nowrap">Technician</th>
                  <th className="py-3 px-3 whitespace-nowrap">Status</th>
                  <th className="py-3 px-3 whitespace-nowrap">SLA</th>
                  <th className="py-3 pl-3 pr-5 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => toggleSort('createdAt')}
                      className="inline-flex items-center justify-end gap-1 hover:text-slate-800 dark:hover:text-slate-200"
                    >
                      Created
                      <ArrowUpDown className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs dark:divide-slate-800">
                {rows.map((ticket) => (
                  <tr
                    key={ticket.id}
                    onClick={() => navigate(`/tickets/${ticket.routeId}`)}
                    className="cursor-pointer transition-colors hover:bg-slate-50/90 dark:hover:bg-slate-800/50"
                  >
                    <td className="py-3.5 pl-5 pr-3 font-mono font-medium text-blue-700 whitespace-nowrap tabular-nums dark:text-blue-400">
                      {ticket.ticketNumber}
                    </td>
                    <td className="py-3.5 px-3 max-w-sm">
                      <p className="truncate font-medium text-slate-900 dark:text-slate-100">{ticket.subject}</p>
                      {(ticket.commentCount > 0 || ticket.attachmentCount > 0) ? (
                        <div className="mt-0.5 flex items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
                          {ticket.commentCount > 0 ? (
                            <span className="inline-flex items-center gap-1 tabular-nums">
                              <MessageSquare className="h-3 w-3" aria-hidden="true" />
                              {ticket.commentCount}
                            </span>
                          ) : null}
                          {ticket.attachmentCount > 0 ? (
                            <span className="inline-flex items-center gap-1 tabular-nums">
                              <Paperclip className="h-3 w-3" aria-hidden="true" />
                              {ticket.attachmentCount}
                            </span>
                          ) : null}
                        </div>
                      ) : null}
                    </td>
                    <td className="py-3.5 px-3 text-slate-600 whitespace-nowrap dark:text-slate-300">
                      {ticket.category}
                    </td>
                    <td className="py-3.5 px-3 text-slate-700 whitespace-nowrap dark:text-slate-200">
                      {ticket.requesterName}
                    </td>
                    <td className="py-3.5 px-3 whitespace-nowrap">
                      <PriorityIndicator priority={ticket.priority} />
                    </td>
                    <td className="py-3.5 px-3 text-slate-600 whitespace-nowrap dark:text-slate-300">
                      {ticket.assignedTechnician ?? 'Unassigned'}
                    </td>
                    <td className="py-3.5 px-3 whitespace-nowrap">
                      <TicketStatusIndicator status={ticket.status} />
                    </td>
                    <td className="py-3.5 px-3 whitespace-nowrap">
                      {(() => {
                        const sla = computeClientSlaStatus({
                          status: ticket.status,
                          priority: ticket.priority,
                          createdAt: ticket.createdAt,
                          dueAt: ticket.dueAt,
                          resolvedAt: ticket.resolvedAt,
                          closedAt: ticket.closedAt,
                        });
                        return <SlaStatusIndicator state={sla.state} label={sla.label} />;
                      })()}
                    </td>
                    <td className="py-3.5 pl-3 pr-5 text-right text-slate-500 whitespace-nowrap tabular-nums dark:text-slate-400">
                      {formatDate(ticket.createdAt)}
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
              Page {pagination.page} of {pagination.totalPages} · {pagination.total} total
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

      <CreateTicketModal
        isOpen={createOpen}
        onClose={() => setCreateOpen(false)}
        dbHealth={dbHealth}
        metaOptions={metaQuery.data ?? null}
        onCreated={() => queryClient.invalidateQueries({ queryKey: ['tickets'] })}
      />
    </div>
  );
}
