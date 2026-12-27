import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Clock,
  History,
  Laptop,
  Lock,
  MessageSquare,
  Paperclip,
  Pencil,
  Send,
  Trash2,
  User,
} from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate, useOutletContext, useParams } from 'react-router-dom';
import { z } from 'zod';
import { TicketAiAssistPanel } from '../components/ai/TicketAiAssistPanel';
import { EmptyState } from '../components/common/EmptyState';
import {
  PriorityIndicator,
  SlaStatusIndicator,
  TicketStatusIndicator,
} from '../components/common/StatusDisplay';
import { ConfirmDeactivateModal } from '../components/employees/ConfirmDeactivateModal';
import type { AppOutletContext } from '../components/layout/AppShell';
import { Button, Input, Modal, Select, Skeleton, Textarea, useToast } from '../components/ui';
import { useAuth } from '../contexts/AuthContext';
import { DEMO_TECHNICIANS, DEMO_TICKETS } from '../data/demoData';
import {
  addTicketAttachmentApi,
  addTicketCommentApi,
  assignTicketApi,
  deleteTicketApi,
  fetchTicketByIdApi,
  fetchTicketMetaOptionsApi,
  updateTicketApi,
} from '../services/ticketsApi';
import type { TicketPriority, TicketStatus } from '../types/helpdesk';
import { formatDateTime } from '../utils/formatters';
import { computeClientSlaStatus, formatMinutesDuration } from '../utils/sla';

const STATUS_OPTIONS: Array<{ value: TicketStatus; label: string }> = [
  { value: 'OPEN', label: 'Open' },
  { value: 'ASSIGNED', label: 'Assigned' },
  { value: 'IN_PROGRESS', label: 'In Progress' },
  { value: 'PENDING', label: 'Pending' },
  { value: 'WAITING', label: 'Waiting' },
  { value: 'RESOLVED', label: 'Resolved' },
  { value: 'CLOSED', label: 'Closed' },
];

const PRIORITY_OPTIONS: Array<{ value: TicketPriority; label: string }> = [
  { value: 'LOW', label: 'Low' },
  { value: 'MEDIUM', label: 'Medium' },
  { value: 'HIGH', label: 'High' },
  { value: 'CRITICAL', label: 'Critical' },
];

const editTicketSchema = z.object({
  subject: z.string().trim().min(5).max(160),
  description: z.string().trim().min(15).max(4000),
  resolutionSummary: z.string().trim().max(2000).optional(),
});

const attachmentSchema = z.object({
  fileName: z.string().trim().min(1, 'Enter a file name').max(160),
  mimeType: z.enum([
    'image/png',
    'image/jpeg',
    'application/pdf',
    'text/plain',
    'text/csv',
    'application/zip',
  ]),
  sizeKb: z.number({ message: 'Enter file size in KB' }).int().min(1, 'Enter file size in KB').max(25600),
});

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function TicketDetailPage() {
  const { ticketId } = useParams<{ ticketId: string }>();
  const { dbHealth } = useOutletContext<AppOutletContext>();
  const { token, isAuthenticated, hasRole } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const isLiveMode = Boolean(dbHealth?.connected && isAuthenticated && token);
  const isStaff = !isLiveMode || hasRole('ADMIN', 'TECHNICIAN');
  const isAdmin = isLiveMode && hasRole('ADMIN');

  const [commentBody, setCommentBody] = useState('');
  const [isInternal, setIsInternal] = useState(false);
  const [commentBusy, setCommentBusy] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [attachOpen, setAttachOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const ticketQuery = useQuery({
    queryKey: ['tickets', 'detail', ticketId],
    queryFn: async () => {
      if (!ticketId) return null;
      const result = await fetchTicketByIdApi(token, ticketId);
      if (!result.ok) throw new Error(result.message);
      return result.data;
    },
    enabled: Boolean(isLiveMode && ticketId),
  });

  const metaQuery = useQuery({
    queryKey: ['tickets', 'meta'],
    queryFn: async () => {
      const result = await fetchTicketMetaOptionsApi(token);
      if (!result.ok) throw new Error(result.message);
      return result.data;
    },
    enabled: Boolean(isLiveMode && isStaff),
  });

  const demoTicket = !isLiveMode
    ? DEMO_TICKETS.find(
        (item) =>
          item.ticketNumber.toLowerCase() === (ticketId ?? '').toLowerCase() ||
          item.id === ticketId
      )
    : null;

  const editForm = useForm<z.infer<typeof editTicketSchema>>({
    resolver: zodResolver(editTicketSchema),
    defaultValues: { subject: '', description: '', resolutionSummary: '' },
  });

  const attachForm = useForm<z.infer<typeof attachmentSchema>>({
    resolver: zodResolver(attachmentSchema),
    defaultValues: { fileName: '', mimeType: 'image/png', sizeKb: 128 },
  });

  if (isLiveMode && ticketQuery.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-6 w-40" />
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <Skeleton className="h-80 lg:col-span-2" />
          <Skeleton className="h-80" />
        </div>
      </div>
    );
  }

  if (isLiveMode && (ticketQuery.isError || !ticketQuery.data)) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <EmptyState
          title={`Ticket "${ticketId}" unavailable`}
          description={
            ticketQuery.isError
              ? (ticketQuery.error as Error).message
              : 'This ticket could not be found in your organization.'
          }
          actionLabel="Back to Tickets"
          onAction={() => navigate('/tickets')}
        />
      </div>
    );
  }

  if (!isLiveMode && !demoTicket) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <EmptyState
          title={`Ticket "${ticketId}" not found`}
          description="This record does not exist in the demo dataset."
          actionLabel="Back to Tickets"
          onAction={() => navigate('/tickets')}
        />
      </div>
    );
  }

  const liveTicket = isLiveMode ? ticketQuery.data! : null;

  const ticket = liveTicket
    ? {
        id: liveTicket.id,
        ticketNumber: liveTicket.ticketNumber,
        subject: liveTicket.subject,
        description: liveTicket.description,
        category: liveTicket.category,
        priority: liveTicket.priority,
        status: liveTicket.status,
        requesterName: liveTicket.requester.fullName,
        requesterEmail: liveTicket.requester.email,
        department: liveTicket.requester.department?.name ?? 'Unassigned',
        assignedTechnicianId: liveTicket.assignee?.id ?? '',
        assignedTechnicianName: liveTicket.assignee?.fullName ?? null,
        linkedAssetTag: liveTicket.asset?.assetTag ?? null,
        linkedAssetName: liveTicket.asset?.deviceName ?? null,
        dueAt: liveTicket.dueAt,
        resolvedAt: liveTicket.resolvedAt,
        closedAt: liveTicket.closedAt,
        resolutionSummary: liveTicket.resolutionSummary,
        createdAt: liveTicket.createdAt,
        updatedAt: liveTicket.updatedAt,
        comments: (liveTicket.comments ?? []).map((c) => ({
          id: c.id,
          authorName: c.author.fullName,
          authorRole: c.author.jobTitle || c.author.role.name,
          body: c.body,
          isInternal: c.isInternal,
          createdAt: c.createdAt,
        })),
        attachments: liveTicket.attachments ?? [],
        history: liveTicket.history ?? [],
      }
    : {
        id: demoTicket!.id,
        ticketNumber: demoTicket!.ticketNumber,
        subject: demoTicket!.subject,
        description: demoTicket!.description,
        category: demoTicket!.category,
        priority: demoTicket!.priority,
        status: demoTicket!.status,
        requesterName: demoTicket!.requesterName,
        requesterEmail: demoTicket!.requesterEmail,
        department: demoTicket!.department,
        assignedTechnicianId: '',
        assignedTechnicianName: demoTicket!.assignedTechnician,
        linkedAssetTag: demoTicket!.linkedAssetTag,
        linkedAssetName: demoTicket!.linkedAssetName,
        dueAt: null,
        resolvedAt: null,
        closedAt: null,
        resolutionSummary: null,
        createdAt: demoTicket!.createdAt,
        updatedAt: demoTicket!.updatedAt,
        comments: demoTicket!.comments,
        attachments: [],
        history: [
          {
            id: 'demo-h1',
            fieldName: 'status',
            oldValue: 'OPEN',
            newValue: demoTicket!.status,
            note: 'Demo workflow preview entry',
            createdAt: demoTicket!.updatedAt,
            actor: demoTicket!.assignedTechnician
              ? { id: 'demo-tech', fullName: demoTicket!.assignedTechnician, employeeCode: 'TEC' }
              : null,
          },
          {
            id: 'demo-h2',
            fieldName: 'status',
            oldValue: null,
            newValue: 'OPEN',
            note: `Ticket ${demoTicket!.ticketNumber} created`,
            createdAt: demoTicket!.createdAt,
            actor: { id: 'demo-req', fullName: demoTicket!.requesterName, employeeCode: 'EMP' },
          },
        ],
      };

  const refreshDetail = () => {
    queryClient.invalidateQueries({ queryKey: ['tickets'] });
  };

  const previewToast = (action: string) =>
    showToast({
      tone: 'info',
      title: 'Demo Preview Mode — Not Saved',
      description: `Connect PostgreSQL (DATABASE_URL) and sign in to persist ${action}.`,
    });

  const handleStatusChange = async (nextStatus: TicketStatus) => {
    if (nextStatus === ticket.status) return;
    if (!isLiveMode) {
      previewToast('status transitions');
      return;
    }
    setActionBusy(true);
    const result = await updateTicketApi(token, ticket.id, { status: nextStatus });
    setActionBusy(false);
    if (!result.ok) {
      showToast({ tone: 'error', title: 'Update Failed', description: result.message });
      return;
    }
    showToast({
      tone: 'success',
      title: 'Status Updated',
      description: `${ticket.ticketNumber} moved to ${nextStatus.replaceAll('_', ' ')}.`,
    });
    refreshDetail();
  };

  const handlePriorityChange = async (nextPriority: TicketPriority) => {
    if (nextPriority === ticket.priority) return;
    if (!isLiveMode) {
      previewToast('priority changes');
      return;
    }
    setActionBusy(true);
    const result = await updateTicketApi(token, ticket.id, { priority: nextPriority });
    setActionBusy(false);
    if (!result.ok) {
      showToast({ tone: 'error', title: 'Update Failed', description: result.message });
      return;
    }
    showToast({
      tone: 'success',
      title: 'Priority Updated',
      description: `${ticket.ticketNumber} priority set to ${nextPriority}.`,
    });
    refreshDetail();
  };

  const handleAssign = async (nextAssigneeId: string) => {
    if (!isLiveMode) {
      previewToast('technician assignments');
      return;
    }
    setActionBusy(true);
    const result = await assignTicketApi(token, ticket.id, {
      assigneeId: nextAssigneeId || null,
    });
    setActionBusy(false);
    if (!result.ok) {
      showToast({ tone: 'error', title: 'Assignment Failed', description: result.message });
      return;
    }
    showToast({
      tone: 'success',
      title: 'Assignment Updated',
      description: result.data.assignee
        ? `Assigned to ${result.data.assignee.fullName}.`
        : 'Ticket returned to unassigned queue.',
    });
    refreshDetail();
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = commentBody.trim();
    if (!trimmed) return;
    if (!isLiveMode) {
      previewToast('comments');
      setCommentBody('');
      return;
    }
    setCommentBusy(true);
    const result = await addTicketCommentApi(token, ticket.id, {
      body: trimmed,
      isInternal: isStaff ? isInternal : false,
    });
    setCommentBusy(false);
    if (!result.ok) {
      showToast({ tone: 'error', title: 'Comment Failed', description: result.message });
      return;
    }
    setCommentBody('');
    setIsInternal(false);
    showToast({
      tone: 'success',
      title: isInternal ? 'Internal Note Added' : 'Reply Posted',
    });
    refreshDetail();
  };

  const openEditModal = () => {
    editForm.reset({
      subject: ticket.subject,
      description: ticket.description,
      resolutionSummary: ticket.resolutionSummary ?? '',
    });
    setEditOpen(true);
  };

  const handleSaveEdit = async (values: z.infer<typeof editTicketSchema>) => {
    if (!isLiveMode) {
      previewToast('ticket edits');
      setEditOpen(false);
      return;
    }
    const result = await updateTicketApi(token, ticket.id, {
      subject: values.subject,
      description: values.description,
      resolutionSummary: values.resolutionSummary?.trim() || null,
    });
    if (!result.ok) {
      showToast({ tone: 'error', title: 'Update Failed', description: result.message });
      return;
    }
    showToast({ tone: 'success', title: 'Ticket Updated' });
    setEditOpen(false);
    refreshDetail();
  };

  const handleAddAttachment = async (values: z.infer<typeof attachmentSchema>) => {
    if (!isLiveMode) {
      previewToast('attachment metadata');
      setAttachOpen(false);
      return;
    }
    const result = await addTicketAttachmentApi(token, ticket.id, {
      fileName: values.fileName,
      mimeType: values.mimeType,
      sizeBytes: values.sizeKb * 1024,
    });
    if (!result.ok) {
      showToast({ tone: 'error', title: 'Attachment Failed', description: result.message });
      return;
    }
    showToast({
      tone: 'success',
      title: 'Attachment Recorded',
      description: `${result.data.fileName} added to ticket metadata.`,
    });
    attachForm.reset();
    setAttachOpen(false);
    refreshDetail();
  };

  const handleDelete = async () => {
    setDeleteError(null);
    setActionBusy(true);
    const result = await deleteTicketApi(token, ticket.id);
    setActionBusy(false);
    if (!result.ok) {
      setDeleteError(result.message);
      return;
    }
    showToast({
      tone: 'success',
      title: 'Ticket Deleted',
      description: `${result.data.ticketNumber} has been removed.`,
    });
    refreshDetail();
    navigate('/tickets');
  };

  const technicianChoices = isLiveMode
    ? [
        { value: '', label: 'Unassigned' },
        ...(metaQuery.data?.technicians ?? []).map((t) => ({
          value: t.id,
          label: t.fullName,
        })),
      ]
    : [
        { value: '', label: 'Unassigned' },
        ...DEMO_TECHNICIANS.map((t) => ({ value: t.id, label: t.fullName })),
      ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/tickets"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to Tickets
        </Link>
        <div className="flex items-center gap-2.5">
          <span className="text-xs text-slate-500 dark:text-slate-400">
            {isLiveMode ? 'PostgreSQL Live Record' : 'DEMO DATA · Interactive Preview'}
          </span>
          {isStaff ? (
            <Button variant="secondary" size="sm" onClick={openEditModal}>
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              Edit
            </Button>
          ) : null}
          {isAdmin ? (
            <Button
              variant="danger"
              size="sm"
              onClick={() => {
                setDeleteError(null);
                setDeleteOpen(true);
              }}
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Delete
            </Button>
          ) : null}
        </div>
      </div>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-3">
        {/* Left Main Content */}
        <div className="space-y-6 lg:col-span-2">
          <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-mono font-semibold text-blue-700 dark:text-blue-400">{ticket.ticketNumber}</span>
              <span aria-hidden="true">·</span>
              <span>{ticket.category}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">Opened {formatDateTime(ticket.createdAt)}</span>
            </div>

            <h2 className="mt-2 font-display text-lg font-semibold text-slate-900 text-balance dark:text-slate-100">
              {ticket.subject}
            </h2>

            <p className="mt-4 text-sm leading-relaxed text-slate-700 whitespace-pre-wrap dark:text-slate-300">
              {ticket.description}
            </p>

            {ticket.resolutionSummary ? (
              <div className="mt-5 rounded-lg border border-emerald-200 bg-emerald-50/70 p-4 text-xs text-emerald-950 dark:border-emerald-900/60 dark:bg-emerald-950/35 dark:text-emerald-200">
                <p className="font-semibold text-emerald-900 dark:text-emerald-300">Resolution Summary</p>
                <p className="mt-1 leading-relaxed">{ticket.resolutionSummary}</p>
              </div>
            ) : null}
          </div>

          {isStaff ? (
            <TicketAiAssistPanel
              ticketNumber={ticket.ticketNumber}
              subject={ticket.subject}
              description={ticket.description}
              category={ticket.category}
              currentPriority={ticket.priority}
              comments={ticket.comments.map((c) => ({
                authorName: c.authorName,
                body: c.body,
                isInternal: c.isInternal,
              }))}
              token={token}
              canApplyPriority={isStaff}
              onApplyPriority={handlePriorityChange}
              onInsertReplyDraft={(draft) => {
                setIsInternal(false);
                setCommentBody(draft);
              }}
            />
          ) : null}

          {/* Comments Thread */}
          <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4 dark:border-slate-800">
              <h3 className="flex items-center gap-2 font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                <MessageSquare className="h-4 w-4 text-slate-500 dark:text-slate-400" aria-hidden="true" />
                Discussion &amp; Work Notes ({ticket.comments.length})
              </h3>
            </div>

            {ticket.comments.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                No comments have been recorded on this ticket yet.
              </div>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {ticket.comments.map((comment) => (
                  <li key={comment.id} className="py-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-slate-900 dark:text-slate-100">{comment.authorName}</span>
                        <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                          ·
                        </span>
                        <span className="text-slate-500 dark:text-slate-400">{comment.authorRole}</span>
                        {comment.isInternal ? (
                          <>
                            <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                              ·
                            </span>
                            <span className="inline-flex items-center gap-1 font-medium text-amber-700 dark:text-amber-400">
                              <Lock className="h-3 w-3" aria-hidden="true" />
                              Internal Note
                            </span>
                          </>
                        ) : null}
                      </div>
                      <span className="text-slate-500 tabular-nums dark:text-slate-400">
                        {formatDateTime(comment.createdAt)}
                      </span>
                    </div>
                    <p className="mt-2 text-sm leading-relaxed text-slate-700 whitespace-pre-wrap dark:text-slate-300">
                      {comment.body}
                    </p>
                  </li>
                ))}
              </ul>
            )}

            <form onSubmit={handleAddComment} className="mt-4 space-y-3 border-t border-slate-100 pt-4 dark:border-slate-800">
              <Textarea
                label={isInternal ? 'Internal Technician Note' : 'Add Reply'}
                rows={3}
                placeholder={
                  isInternal
                    ? 'Private diagnostic notes visible only to IT staff...'
                    : 'Write an update for the requester or support team...'
                }
                value={commentBody}
                onChange={(e) => setCommentBody(e.target.value)}
              />
              <div className="flex flex-wrap items-center justify-between gap-3">
                {isStaff ? (
                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                    <input
                      type="checkbox"
                      checked={isInternal}
                      onChange={(e) => setIsInternal(e.target.checked)}
                      className="rounded border-slate-300 text-blue-600 focus:ring-blue-600 dark:border-slate-600 dark:bg-slate-800"
                    />
                    Mark as internal note (hidden from employee)
                  </label>
                ) : (
                  <span />
                )}
                <Button
                  type="submit"
                  size="sm"
                  isLoading={commentBusy}
                  disabled={!commentBody.trim()}
                >
                  <Send className="h-3.5 w-3.5" aria-hidden="true" />
                  {isInternal ? 'Save Note' : 'Post Reply'}
                </Button>
              </div>
            </form>
          </div>

          {/* Attachments Metadata */}
          <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4 dark:border-slate-800">
              <h3 className="flex items-center gap-2 font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                <Paperclip className="h-4 w-4 text-slate-500 dark:text-slate-400" aria-hidden="true" />
                Attachments ({ticket.attachments.length})
              </h3>
              <Button variant="secondary" size="sm" onClick={() => setAttachOpen(true)}>
                Record Attachment
              </Button>
            </div>
            {ticket.attachments.length === 0 ? (
              <p className="py-5 text-center text-xs text-slate-500 dark:text-slate-400">
                No attachment metadata recorded yet. (Binary object storage wiring is scheduled for
                production deployment.)
              </p>
            ) : (
              <ul className="divide-y divide-slate-100 text-xs dark:divide-slate-800">
                {ticket.attachments.map((att) => (
                  <li key={att.id} className="flex items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-slate-900 dark:text-slate-100">{att.fileName}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {att.mimeType} · {formatBytes(att.sizeBytes)} · by {att.uploadedBy.fullName}
                      </p>
                    </div>
                    <span className="shrink-0 text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                      {formatDateTime(att.createdAt)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {/* Right Metadata Sidebar */}
        <aside className="space-y-6">
          <div className="space-y-5 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              Ticket Properties
            </h3>

            <dl className="divide-y divide-slate-100 text-xs dark:divide-slate-800">
              <div className="space-y-2 py-3">
                <dt className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                  <span>Status</span>
                  <TicketStatusIndicator status={ticket.status} />
                </dt>
                <dd>
                  <select
                    value={ticket.status}
                    disabled={actionBusy}
                    onChange={(e) => handleStatusChange(e.target.value as TicketStatus)}
                    aria-label="Update ticket status"
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-blue-600 focus:bg-white focus:outline-none disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:border-blue-500 dark:focus:bg-slate-800"
                  >
                    {STATUS_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </dd>
              </div>

              <div className="space-y-2 py-3">
                <dt className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                  <span>Priority</span>
                  <PriorityIndicator priority={ticket.priority} />
                </dt>
                {isStaff ? (
                  <dd>
                    <select
                      value={ticket.priority}
                      disabled={actionBusy}
                      onChange={(e) => handlePriorityChange(e.target.value as TicketPriority)}
                      aria-label="Update ticket priority"
                      className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-blue-600 focus:bg-white focus:outline-none disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:border-blue-500 dark:focus:bg-slate-800"
                    >
                      {PRIORITY_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </dd>
                ) : null}
              </div>

              <div className="space-y-2 py-3">
                <dt className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                  <span>Assigned Technician</span>
                  <span className="font-medium text-slate-900 dark:text-slate-100">
                    {ticket.assignedTechnicianName ?? 'Unassigned'}
                  </span>
                </dt>
                {isStaff ? (
                  <dd>
                    <select
                      value={ticket.assignedTechnicianId}
                      disabled={actionBusy}
                      onChange={(e) => handleAssign(e.target.value)}
                      aria-label="Assign technician"
                      className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-blue-600 focus:bg-white focus:outline-none disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:border-blue-500 dark:focus:bg-slate-800"
                    >
                      {technicianChoices.map((opt) => (
                        <option key={opt.value || 'none'} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </dd>
                ) : null}
              </div>

              {(() => {
                const sla = computeClientSlaStatus({
                  status: ticket.status,
                  priority: ticket.priority,
                  createdAt: ticket.createdAt,
                  dueAt: ticket.dueAt,
                  resolvedAt: ticket.resolvedAt,
                  closedAt: ticket.closedAt,
                });
                const barFill =
                  sla.state === 'BREACHED'
                    ? '#DC2626'
                    : sla.state === 'AT_RISK'
                      ? '#D97706'
                      : sla.state === 'MET'
                        ? '#059669'
                        : '#2563EB';
                return (
                  <div className="space-y-2 py-3">
                    <dt className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                      <span className="inline-flex items-center gap-1.5">
                        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                        SLA Status
                      </span>
                      <SlaStatusIndicator state={sla.state} label={sla.label} />
                    </dt>
                    {sla.dueAt ? (
                      <dd className="space-y-1.5">
                        <div className="flex items-center justify-between text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                          <span>Target: {formatDateTime(sla.dueAt)}</span>
                          {sla.minutesRemaining !== null &&
                          ticket.status !== 'RESOLVED' &&
                          ticket.status !== 'CLOSED' ? (
                            <span
                              className={
                                sla.minutesRemaining < 0
                                  ? 'font-medium text-red-700 dark:text-red-400'
                                  : 'text-slate-600 dark:text-slate-300'
                              }
                            >
                              {sla.minutesRemaining < 0
                                ? `${formatMinutesDuration(sla.minutesRemaining)} overdue`
                                : `${formatMinutesDuration(sla.minutesRemaining)} left`}
                            </span>
                          ) : null}
                        </div>
                        <svg
                          viewBox="0 0 100 4"
                          preserveAspectRatio="none"
                          className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"
                          aria-label={`SLA elapsed ${sla.percentElapsed ?? 0}%`}
                        >
                          <rect
                            x="0"
                            y="0"
                            width={Math.max(4, sla.percentElapsed ?? 0)}
                            height="4"
                            fill={barFill}
                            rx="2"
                          />
                        </svg>
                      </dd>
                    ) : null}
                  </div>
                );
              })()}

              <div className="flex items-center justify-between py-3">
                <dt className="text-slate-500 dark:text-slate-400">Last Updated</dt>
                <dd className="text-slate-700 tabular-nums dark:text-slate-300">{formatDateTime(ticket.updatedAt)}</dd>
              </div>
            </dl>

            <div className="space-y-2 border-t border-slate-100 pt-4 dark:border-slate-800">
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Requester</p>
              <div className="flex items-start gap-2.5 text-xs">
                <User className="mt-0.5 h-4 w-4 shrink-0 text-slate-400 dark:text-slate-500" aria-hidden="true" />
                <div>
                  <p className="font-medium text-slate-900 dark:text-slate-100">{ticket.requesterName}</p>
                  <p className="text-slate-500 dark:text-slate-400">{ticket.department}</p>
                  <p className="text-slate-500 dark:text-slate-400">{ticket.requesterEmail}</p>
                </div>
              </div>
            </div>

            <div className="space-y-2 border-t border-slate-100 pt-4 dark:border-slate-800">
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Linked Hardware Asset</p>
              {ticket.linkedAssetTag ? (
                <div className="flex items-start gap-2.5 text-xs">
                  <Laptop className="mt-0.5 h-4 w-4 shrink-0 text-slate-400 dark:text-slate-500" aria-hidden="true" />
                  <div>
                    <p className="font-mono font-medium text-blue-700 dark:text-blue-400">{ticket.linkedAssetTag}</p>
                    <p className="text-slate-700 dark:text-slate-300">{ticket.linkedAssetName}</p>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-slate-500 dark:text-slate-400">No hardware asset linked to this request.</p>
              )}
            </div>
          </div>

          {/* History Timeline */}
          <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <h3 className="flex items-center gap-2 font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              <History className="h-4 w-4 text-slate-500 dark:text-slate-400" aria-hidden="true" />
              History Timeline
            </h3>
            {ticket.history.length === 0 ? (
              <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">No history entries recorded yet.</p>
            ) : (
              <ol className="mt-4 space-y-3 border-l border-slate-200 pl-4 text-xs dark:border-slate-700">
                {ticket.history.map((entry) => (
                  <li key={entry.id} className="relative">
                    <span
                      className="absolute -left-[21px] top-1.5 h-2 w-2 rounded-full bg-slate-300 dark:bg-slate-600"
                      aria-hidden="true"
                    />
                    <p className="font-medium text-slate-800 dark:text-slate-200">
                      {entry.fieldName.toUpperCase()}:{' '}
                      <span className="font-normal text-slate-600 dark:text-slate-400">
                        {entry.oldValue ? `${entry.oldValue} → ` : ''}
                        {entry.newValue ?? 'Updated'}
                      </span>
                    </p>
                    {entry.note ? <p className="mt-0.5 text-slate-500 dark:text-slate-400">{entry.note}</p> : null}
                    <p className="mt-0.5 text-[11px] text-slate-400 tabular-nums dark:text-slate-500">
                      {entry.actor?.fullName ?? 'System'} · {formatDateTime(entry.createdAt)}
                    </p>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </aside>
      </div>

      {/* Edit Modal */}
      <Modal
        isOpen={editOpen}
        onClose={() => setEditOpen(false)}
        title="Edit Ticket Details"
        maxWidth="lg"
      >
        <form onSubmit={editForm.handleSubmit(handleSaveEdit)} className="space-y-4">
          <Input
            label="Subject"
            error={editForm.formState.errors.subject?.message}
            {...editForm.register('subject')}
          />
          <Textarea
            label="Description"
            rows={4}
            error={editForm.formState.errors.description?.message}
            {...editForm.register('description')}
          />
          <Textarea
            label="Resolution Summary (Optional)"
            rows={3}
            placeholder="Root cause and steps taken to resolve the issue..."
            error={editForm.formState.errors.resolutionSummary?.message}
            {...editForm.register('resolutionSummary')}
          />
          <div className="flex justify-end gap-2.5 border-t border-slate-200 pt-4 dark:border-slate-800">
            <Button variant="secondary" onClick={() => setEditOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={editForm.formState.isSubmitting}>
              Save Changes
            </Button>
          </div>
        </form>
      </Modal>

      {/* Attachment Metadata Modal */}
      <Modal
        isOpen={attachOpen}
        onClose={() => setAttachOpen(false)}
        title="Record Attachment Metadata"
        description="Allowed types: PNG, JPEG, PDF, TXT, CSV, ZIP (up to 25 MB)."
        maxWidth="md"
      >
        <form onSubmit={attachForm.handleSubmit(handleAddAttachment)} className="space-y-4">
          <Input
            label="File Name"
            placeholder="dns-diagnostics.txt"
            error={attachForm.formState.errors.fileName?.message}
            {...attachForm.register('fileName')}
          />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select
              label="MIME Type"
              options={[
                { value: 'image/png', label: 'PNG Image' },
                { value: 'image/jpeg', label: 'JPEG Image' },
                { value: 'application/pdf', label: 'PDF Document' },
                { value: 'text/plain', label: 'Plain Text' },
                { value: 'text/csv', label: 'CSV' },
                { value: 'application/zip', label: 'ZIP Archive' },
              ]}
              error={attachForm.formState.errors.mimeType?.message}
              {...attachForm.register('mimeType')}
            />
            <Input
              label="Size (KB)"
              type="number"
              min={1}
              max={25600}
              error={attachForm.formState.errors.sizeKb?.message}
              {...attachForm.register('sizeKb', { valueAsNumber: true })}
            />
          </div>
          <div className="flex justify-end gap-2.5 border-t border-slate-200 pt-4 dark:border-slate-800">
            <Button variant="secondary" onClick={() => setAttachOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={attachForm.formState.isSubmitting}>
              Save Metadata
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDeactivateModal
        isOpen={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title="Delete Ticket"
        description={`Are you sure you want to permanently delete ${ticket.ticketNumber} ("${ticket.subject}")? This removes all comments, history, and attachment records.`}
        confirmLabel="Delete Ticket"
        isLoading={actionBusy}
        error={deleteError}
        onConfirm={handleDelete}
      />
    </div>
  );
}
