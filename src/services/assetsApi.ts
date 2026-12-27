import type { AssetCondition, WarrantyStatus } from '../types/helpdesk';

export type ApiAssetType =
  | 'LAPTOP'
  | 'DESKTOP'
  | 'MONITOR'
  | 'KEYBOARD'
  | 'MOUSE'
  | 'PRINTER'
  | 'NETWORK'
  | 'NETWORK_DEVICE'
  | 'MOBILE'
  | 'SERVER'
  | 'SOFTWARE_LICENSE'
  | 'PERIPHERAL'
  | 'OTHER';

export type ApiAssetStatus = 'AVAILABLE' | 'ASSIGNED' | 'UNDER_MAINTENANCE' | 'RETIRED';

export interface AssetUserSummary {
  id: string;
  employeeCode: string;
  fullName: string;
  email: string;
  department: { id: string; name: string; code: string } | null;
}

export interface ApiAssetAssignment {
  id: string;
  assignedAt: string;
  returnedAt: string | null;
  notes: string | null;
  user: AssetUserSummary;
  assignedBy: { id: string; fullName: string; employeeCode: string } | null;
}

export interface ApiAssetRecord {
  id: string;
  assetTag: string;
  serialNumber: string;
  deviceName: string;
  deviceType: ApiAssetType;
  status: ApiAssetStatus;
  manufacturer: string | null;
  model: string | null;
  purchaseDate: string;
  warrantyExpiresAt: string | null;
  warrantyStatus: WarrantyStatus;
  condition: AssetCondition;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  assignedTo: AssetUserSummary | null;
  _count?: { tickets: number; assignments: number };
  assignments?: ApiAssetAssignment[];
  tickets?: Array<{
    id: string;
    ticketNumber: string;
    subject: string;
    priority: string;
    status: string;
    createdAt: string;
  }>;
}

export interface AssetPaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

interface Envelope<T> {
  success: boolean;
  data?: T;
  meta?: { pagination?: AssetPaginationMeta };
  error?: { code: string; message: string };
}

async function apiCall<T>(
  url: string,
  token: string | null,
  options: RequestInit = {}
): Promise<
  | { ok: true; data: T; pagination?: AssetPaginationMeta }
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

export function fetchAssetsApi(token: string | null, query: string) {
  return apiCall<ApiAssetRecord[]>(`/api/assets${query}`, token);
}

export function fetchAssetMetaOptionsApi(token: string | null) {
  return apiCall<{ employees: AssetUserSummary[] }>('/api/assets/meta/options', token);
}

export function fetchAssetByIdApi(token: string | null, id: string) {
  return apiCall<ApiAssetRecord>(`/api/assets/${id}`, token);
}

export function createAssetApi(
  token: string | null,
  payload: {
    assetTag: string;
    serialNumber: string;
    deviceName: string;
    deviceType: ApiAssetType;
    status?: ApiAssetStatus;
    manufacturer?: string | null;
    model?: string | null;
    purchaseDate: string;
    warrantyExpiresAt?: string | null;
    condition?: AssetCondition;
    notes?: string | null;
    assignedToId?: string | null;
  }
) {
  return apiCall<ApiAssetRecord>('/api/assets', token, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateAssetApi(
  token: string | null,
  id: string,
  payload: {
    deviceName?: string;
    deviceType?: ApiAssetType;
    status?: ApiAssetStatus;
    manufacturer?: string | null;
    model?: string | null;
    purchaseDate?: string;
    warrantyExpiresAt?: string | null;
    condition?: AssetCondition;
    notes?: string | null;
  }
) {
  return apiCall<ApiAssetRecord>(`/api/assets/${id}`, token, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function assignAssetApi(
  token: string | null,
  id: string,
  payload: { userId: string; notes?: string }
) {
  return apiCall<ApiAssetRecord>(`/api/assets/${id}/assign`, token, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function returnAssetApi(
  token: string | null,
  id: string,
  payload: {
    condition?: AssetCondition;
    nextStatus?: 'AVAILABLE' | 'UNDER_MAINTENANCE';
    notes?: string;
  }
) {
  return apiCall<ApiAssetRecord>(`/api/assets/${id}/return`, token, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function retireAssetApi(token: string | null, id: string, notes?: string) {
  return apiCall<ApiAssetRecord>(`/api/assets/${id}/retire`, token, {
    method: 'POST',
    body: JSON.stringify({ notes }),
  });
}
