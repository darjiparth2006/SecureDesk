import type { TicketPriority, TicketStatus } from '../types/helpdesk';

export interface TicketUserSummary {
  id: string;
  employeeCode: string;
  fullName: string;
  email: string;
  jobTitle: string | null;
  department: { id: string; name: string; code: string } | null;
  role: { code: string; name: string };
}

export interface ApiTicketComment {
  id: string;
  body: string;
  isInternal: boolean;
  createdAt: string;
  author: TicketUserSummary;
}

export interface ApiTicketAttachment {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  storageKey: string;
  createdAt: string;
  uploadedBy: { id: string; fullName: string; email: string };
}

export interface ApiTicketHistory {
  id: string;
  fieldName: string;
  oldValue: string | null;
  newValue: string | null;
  note: string | null;
  createdAt: string;
  actor: { id: string; fullName: string; employeeCode: string } | null;
}

export interface ApiTicketRecord {
  id: string;
  ticketNumber: string;
  subject: string;
  description: string;
  category: string;
  priority: TicketPriority;
  status: TicketStatus;
  dueAt: string | null;
  firstResponseAt: string | null;
  resolvedAt: string | null;
  closedAt: string | null;
  resolutionSummary: string | null;
  createdAt: string;
  updatedAt: string;
  requester: TicketUserSummary;
  assignee: TicketUserSummary | null;
  asset: {
    id: string;
    assetTag: string;
    deviceName: string;
    deviceType: string;
    status?: string;
    condition?: string;
  } | null;
  _count?: { comments: number; attachments: number };
  comments?: ApiTicketComment[];
  attachments?: ApiTicketAttachment[];
  history?: ApiTicketHistory[];
}

export interface TicketMetaOptions {
  technicians: Array<{
    id: string;
    fullName: string;
    employeeCode: string;
    jobTitle: string | null;
  }>;
  assets: Array<{
    id: string;
    assetTag: string;
    deviceName: string;
    deviceType: string;
  }>;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

interface Envelope<T> {
  success: boolean;
  data?: T;
  meta?: { pagination?: PaginationMeta };
  error?: { code: string; message: string };
}

async function apiCall<T>(
  url: string,
  token: string | null,
  options: RequestInit = {}
): Promise<
  | { ok: true; data: T; pagination?: PaginationMeta }
  | { ok: false; status: number; code: string; message: string }
> {
  try {
    const response = await fetch(url, {
      ...options,
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(options.headers ?? {}),
      },
    });
    const json = (await response.json()) as Envelope<T>;
    if (response.ok && json.success && json.data !== undefined) {
      return { ok: true, data: json.data, pagination: json.meta?.pagination };
    }
    return {
      ok: false,
      status: response.status,
      code: json.error?.code ?? 'REQUEST_FAILED',
      message: json.error?.message ?? 'Unable to complete request.',
    };
  } catch {
    return { ok: false, status: 0, code: 'NETWORK_ERROR', message: 'Unable to reach server API.' };
  }
}

export function fetchTicketsApi(token: string | null, query: string) {
  return apiCall<ApiTicketRecord[]>(`/api/tickets${query}`, token);
}

export function fetchTicketMetaOptionsApi(token: string | null) {
  return apiCall<TicketMetaOptions>('/api/tickets/meta/options', token);
}

export function fetchTicketByIdApi(token: string | null, id: string) {
  return apiCall<ApiTicketRecord>(`/api/tickets/${id}`, token);
}

export function createTicketApi(
  token: string | null,
  payload: {
    subject: string;
    description: string;
    category: string;
    priority: TicketPriority;
    requesterEmail?: string;
    assetTag?: string | null;
    assigneeId?: string | null;
  }
) {
  return apiCall<ApiTicketRecord>('/api/tickets', token, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateTicketApi(
  token: string | null,
  id: string,
  payload: {
    subject?: string;
    description?: string;
    category?: string;
    priority?: TicketPriority;
    status?: TicketStatus;
    resolutionSummary?: string | null;
    note?: string;
  }
) {
  return apiCall<ApiTicketRecord>(`/api/tickets/${id}`, token, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function assignTicketApi(
  token: string | null,
  id: string,
  payload: { assigneeId: string | null; note?: string }
) {
  return apiCall<ApiTicketRecord>(`/api/tickets/${id}/assign`, token, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function addTicketCommentApi(
  token: string | null,
  id: string,
  payload: { body: string; isInternal: boolean }
) {
  return apiCall<ApiTicketComment>(`/api/tickets/${id}/comments`, token, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function addTicketAttachmentApi(
  token: string | null,
  id: string,
  payload: { fileName: string; mimeType: string; sizeBytes: number }
) {
  return apiCall<ApiTicketAttachment>(`/api/tickets/${id}/attachments`, token, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function deleteTicketApi(token: string | null, id: string) {
  return apiCall<{ deletedId: string; ticketNumber: string }>(`/api/tickets/${id}`, token, {
    method: 'DELETE',
  });
}
