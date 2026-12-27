export type NotificationType =
  | 'TICKET_CREATED'
  | 'TICKET_ASSIGNED'
  | 'TICKET_STATUS_UPDATED'
  | 'COMMENT_ADDED'
  | 'SLA_WARNING'
  | 'ASSET_ASSIGNED'
  | 'SYSTEM';

export interface NotificationItem {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  relatedEntityType: string | null;
  relatedEntityId: string | null;
  isRead: boolean;
  readAt: string | null;
  createdAt: string;
}

interface Envelope<T> {
  success: boolean;
  data?: T;
  error?: { code: string; message: string };
}

async function notifCall<T>(
  url: string,
  token: string | null,
  options: RequestInit = {}
): Promise<
  | { ok: true; data: T }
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
      return { ok: true, data: json.data };
    }
    return {
      ok: false,
      status: response.status,
      code: json.error?.code ?? 'NOTIFICATION_ERROR',
      message: json.error?.message ?? 'Unable to complete notification request.',
    };
  } catch {
    return {
      ok: false,
      status: 0,
      code: 'NETWORK_ERROR',
      message: 'Unable to reach SecureDesk API.',
    };
  }
}

export function fetchNotificationsApi(
  token: string | null,
  params?: { unreadOnly?: boolean; limit?: number }
) {
  const qs = new URLSearchParams();
  if (params?.unreadOnly) qs.set('unreadOnly', 'true');
  if (params?.limit) qs.set('limit', String(params.limit));
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return notifCall<{ items: NotificationItem[]; unreadCount: number }>(
    `/api/notifications${suffix}`,
    token
  );
}

export function fetchUnreadCountApi(token: string | null) {
  return notifCall<{ unreadCount: number }>('/api/notifications/unread-count', token);
}

export function markNotificationReadApi(token: string | null, id: string) {
  return notifCall<{ id: string; isRead: boolean; readAt: string | null }>(
    `/api/notifications/${id}/read`,
    token,
    { method: 'PATCH' }
  );
}

export function markAllNotificationsReadApi(token: string | null) {
  return notifCall<{ updatedCount: number }>('/api/notifications/read-all', token, {
    method: 'PATCH',
  });
}

export function scanSlaAlertsApi(token: string | null) {
  return notifCall<{
    evaluatedTickets: number;
    alertsTriggered: number;
    notificationsCreated: number;
    scannedAt: string;
  }>('/api/notifications/scan-sla', token, { method: 'POST' });
}
