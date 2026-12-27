import { triggerFileDownload } from '../utils/export';

export interface AuditLogRecord {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  entityLabel: string;
  details: string;
  ipAddress: string | null;
  createdAt: string;
  actor: {
    id: string;
    fullName: string;
    email: string;
    roleName: string;
  } | null;
}

export interface AuditPaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

interface Envelope<T> {
  success: boolean;
  data?: T;
  meta?: { pagination?: AuditPaginationMeta };
  error?: { code: string; message: string };
}

export async function fetchAuditLogsApi(
  token: string | null,
  queryString: string
): Promise<
  | { ok: true; data: AuditLogRecord[]; pagination?: AuditPaginationMeta }
  | { ok: false; status: number; message: string }
> {
  try {
    const response = await fetch(`/api/activity${queryString}`, {
      headers: {
        Accept: 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    });
    const json = (await response.json()) as Envelope<AuditLogRecord[]>;
    if (response.ok && json.success && json.data) {
      return { ok: true, data: json.data, pagination: json.meta?.pagination };
    }
    return {
      ok: false,
      status: response.status,
      message: json.error?.message ?? 'Unable to load audit logs.',
    };
  } catch {
    return { ok: false, status: 0, message: 'Unable to reach SecureDesk API.' };
  }
}

export async function downloadServerAuditExportApi(
  token: string | null,
  queryString: string,
  format: 'csv' | 'json'
): Promise<{ ok: true } | { ok: false; message: string }> {
  try {
    const separator = queryString ? '&' : '?';
    const response = await fetch(`/api/activity/export${queryString}${separator}format=${format}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!response.ok) {
      const text = await response.text();
      try {
        const json = JSON.parse(text) as Envelope<unknown>;
        return { ok: false, message: json.error?.message ?? 'Audit export failed.' };
      } catch {
        return { ok: false, message: 'Audit export failed.' };
      }
    }
    const blob = await response.blob();
    triggerFileDownload(blob, `securedesk-audit-logs.${format}`);
    return { ok: true };
  } catch {
    return { ok: false, message: 'Network error while exporting audit logs.' };
  }
}
