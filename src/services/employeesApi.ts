export interface DepartmentRecord {
  id: string;
  name: string;
  code: string;
  costCenter: string | null;
  memberCount: number;
}

export interface ApiEmployeeRecord {
  id: string;
  employeeCode: string;
  fullName: string;
  email: string;
  jobTitle: string | null;
  location: string | null;
  accountStatus: 'ACTIVE' | 'INVITED' | 'SUSPENDED' | 'DEACTIVATED';
  isTechnician: boolean;
  isActive: boolean;
  department: { id: string; name: string; code: string } | null;
  role: { id: string; name: string; code: string };
  assignedAssets: Array<{
    id: string;
    assetTag: string;
    deviceName: string;
    deviceType: string;
    status: string;
    condition: string;
  }>;
  requestedTickets?: Array<{
    id: string;
    ticketNumber: string;
    subject: string;
    priority: string;
    status: string;
    createdAt: string;
  }>;
}

interface Envelope<T> {
  success: boolean;
  data?: T;
  error?: { code: string; message: string };
}

async function apiCall<T>(
  url: string,
  token: string | null,
  options: RequestInit = {}
): Promise<{ ok: true; data: T } | { ok: false; status: number; code: string; message: string }> {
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
      code: json.error?.code ?? 'REQUEST_FAILED',
      message: json.error?.message ?? 'Unable to complete request.',
    };
  } catch {
    return { ok: false, status: 0, code: 'NETWORK_ERROR', message: 'Unable to reach server API.' };
  }
}

export function fetchEmployeesApi(token: string | null, query: string) {
  return apiCall<ApiEmployeeRecord[]>(`/api/employees${query}`, token);
}

export function fetchEmployeeByIdApi(token: string | null, id: string) {
  return apiCall<ApiEmployeeRecord>(`/api/employees/${id}`, token);
}

export function fetchDepartmentsApi(token: string | null) {
  return apiCall<DepartmentRecord[]>('/api/departments', token);
}

export function createEmployeeApi(
  token: string | null,
  payload: {
    employeeCode: string;
    fullName: string;
    email: string;
    departmentId?: string | null;
    roleCode: 'EMPLOYEE' | 'TECHNICIAN' | 'ADMIN';
    jobTitle?: string | null;
    location?: string | null;
  }
) {
  return apiCall<ApiEmployeeRecord>('/api/employees', token, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateEmployeeApi(
  token: string | null,
  id: string,
  payload: {
    fullName?: string;
    departmentId?: string | null;
    roleCode?: 'EMPLOYEE' | 'TECHNICIAN' | 'ADMIN';
    jobTitle?: string | null;
    location?: string | null;
    accountStatus?: 'ACTIVE' | 'INVITED' | 'SUSPENDED' | 'DEACTIVATED';
  }
) {
  return apiCall<ApiEmployeeRecord>(`/api/employees/${id}`, token, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function deactivateEmployeeApi(token: string | null, id: string) {
  return apiCall<{
    employee: ApiEmployeeRecord;
    warnings?: { assignedAssetsCount: number; openTicketsCount: number };
  }>(`/api/employees/${id}`, token, {
    method: 'DELETE',
  });
}

export function createDepartmentApi(
  token: string | null,
  payload: { name: string; code: string; costCenter?: string | null }
) {
  return apiCall<DepartmentRecord>('/api/departments', token, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateDepartmentApi(
  token: string | null,
  id: string,
  payload: { name?: string; code?: string; costCenter?: string | null }
) {
  return apiCall<DepartmentRecord>(`/api/departments/${id}`, token, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function deleteDepartmentApi(token: string | null, id: string) {
  return apiCall<{ deletedId: string }>(`/api/departments/${id}`, token, {
    method: 'DELETE',
  });
}
