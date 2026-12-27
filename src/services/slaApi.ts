import type { TicketPriority, TicketStatus } from '../types/helpdesk';
import type { SlaStatusResult } from '../utils/sla';

export interface SlaConfigItem {
  id: string | null;
  priority: TicketPriority;
  firstResponseMinutes: number;
  resolutionMinutes: number;
  escalationMinutes: number;
  isActive: boolean;
  updatedAt: string | null;
  isDefault: boolean;
}

export interface SlaComplianceSummaryResponse {
  summary: {
    totalTickets: number;
    onTrack: number;
    atRisk: number;
    breached: number;
    met: number;
    paused: number;
    complianceRate: number;
  };
  activeAlerts: Array<{
    ticketId: string;
    ticketNumber: string;
    subject: string;
    priority: TicketPriority;
    status: TicketStatus;
    assigneeName: string | null;
    sla: SlaStatusResult;
  }>;
  evaluatedAt: string;
}

interface Envelope<T> {
  success: boolean;
  data?: T;
  error?: { code: string; message: string };
}

async function slaApiCall<T>(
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
      code: json.error?.code ?? 'SLA_API_ERROR',
      message: json.error?.message ?? 'Unable to complete SLA request.',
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

export function fetchSlaConfigurationsApi(token: string | null) {
  return slaApiCall<SlaConfigItem[]>('/api/sla/configurations', token);
}

export function fetchSlaSummaryApi(token: string | null) {
  return slaApiCall<SlaComplianceSummaryResponse>('/api/sla/summary', token);
}

export function updateSlaConfigurationApi(
  token: string | null,
  priority: TicketPriority,
  payload: {
    firstResponseMinutes: number;
    resolutionMinutes: number;
    escalationMinutes: number;
    isActive: boolean;
  }
) {
  return slaApiCall<SlaConfigItem>(`/api/sla/configurations/${priority}`, token, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}
