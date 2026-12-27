import { triggerFileDownload } from '../utils/export';

export type ReportRange = '30d' | '90d' | '6m' | '12m';
export type ReportDataset = 'tickets' | 'assets' | 'technicians';

export interface ReportsOverviewResponse {
  range: ReportRange;
  generatedAt: string;
  kpis: {
    totalTickets: number;
    resolvedTickets: number;
    avgResolutionHours: number;
    firstContactRate: number;
    slaComplianceRate: number;
    fleetHealthRate: number;
    totalAssets: number;
    expiringWarranties: number;
  };
  trends: Array<{ label: string; opened: number; resolved: number }>;
  categories: Array<{ category: string; count: number }>;
  priorities: Array<{ priority: string; count: number }>;
  technicianPerformance: Array<{
    id: string;
    name: string;
    resolved: number;
    active: number;
    avgResolutionHours: number;
  }>;
  assetDistribution: Array<{ type: string; count: number }>;
}

interface Envelope<T> {
  success: boolean;
  data?: T;
  error?: { code: string; message: string };
}

export async function fetchReportsOverviewApi(
  token: string | null,
  range: ReportRange
): Promise<
  | { ok: true; data: ReportsOverviewResponse }
  | { ok: false; status: number; message: string }
> {
  try {
    const response = await fetch(`/api/reports/overview?range=${encodeURIComponent(range)}`, {
      headers: {
        Accept: 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    });
    const json = (await response.json()) as Envelope<ReportsOverviewResponse>;
    if (response.ok && json.success && json.data) {
      return { ok: true, data: json.data };
    }
    return {
      ok: false,
      status: response.status,
      message: json.error?.message ?? 'Unable to load reports overview.',
    };
  } catch {
    return { ok: false, status: 0, message: 'Unable to reach SecureDesk API.' };
  }
}

export async function downloadServerReportExportApi(
  token: string | null,
  params: { dataset: ReportDataset; format: 'csv' | 'json'; range: ReportRange }
): Promise<{ ok: true } | { ok: false; message: string }> {
  try {
    const qs = new URLSearchParams(params).toString();
    const response = await fetch(`/api/reports/export?${qs}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!response.ok) {
      const text = await response.text();
      try {
        const json = JSON.parse(text) as Envelope<unknown>;
        return { ok: false, message: json.error?.message ?? 'Export failed.' };
      } catch {
        return { ok: false, message: 'Export failed.' };
      }
    }
    const blob = await response.blob();
    const ext = params.format;
    triggerFileDownload(blob, `securedesk-${params.dataset}-${params.range}.${ext}`);
    return { ok: true };
  } catch {
    return { ok: false, message: 'Network error while exporting report.' };
  }
}
