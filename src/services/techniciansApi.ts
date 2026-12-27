export type WorkloadStatus = 'AVAILABLE' | 'BUSY' | 'OVERLOADED' | 'UNAVAILABLE';
export type SkillProficiency = 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED' | 'EXPERT';

export interface ApiTechnicianSkill {
  id: string;
  skillName: string;
  proficiency: SkillProficiency;
  yearsOfExp: number;
}

export interface ApiTechnicianRecord {
  id: string;
  employeeCode: string;
  fullName: string;
  email: string;
  jobTitle: string | null;
  location: string | null;
  isAvailable: boolean;
  maxActiveTickets: number;
  department: { id: string; name: string; code: string } | null;
  role: { code: string; name: string };
  skills: ApiTechnicianSkill[];
  activeTickets: number;
  resolvedTickets: number;
  avgResolutionHours: number;
  utilizationPct: number;
  workloadStatus: WorkloadStatus;
  activeQueue?: Array<{
    id: string;
    ticketNumber: string;
    subject: string;
    priority: string;
    status: string;
    createdAt: string;
    updatedAt: string;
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

export function fetchTechniciansApi(token: string | null, query = '') {
  return apiCall<ApiTechnicianRecord[]>(`/api/technicians${query}`, token);
}

export function fetchTechnicianByIdApi(token: string | null, id: string) {
  return apiCall<ApiTechnicianRecord>(`/api/technicians/${id}`, token);
}

export function updateTechnicianApi(
  token: string | null,
  id: string,
  payload: { isAvailable?: boolean; maxActiveTickets?: number }
) {
  return apiCall<{ id: string; isAvailable: boolean; maxActiveTickets: number }>(
    `/api/technicians/${id}`,
    token,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }
  );
}

export function addTechnicianSkillApi(
  token: string | null,
  id: string,
  payload: { skillName: string; proficiency: SkillProficiency; yearsOfExp: number }
) {
  return apiCall<ApiTechnicianSkill>(`/api/technicians/${id}/skills`, token, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function removeTechnicianSkillApi(token: string | null, id: string, skillId: string) {
  return apiCall<{ deletedId: string }>(`/api/technicians/${id}/skills/${skillId}`, token, {
    method: 'DELETE',
  });
}

export function reassignTechnicianQueueApi(
  token: string | null,
  id: string,
  payload: { targetTechnicianId: string; ticketIds?: string[]; note?: string }
) {
  return apiCall<{ reassignedCount: number; ticketNumbers: string[] }>(
    `/api/technicians/${id}/reassign`,
    token,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    }
  );
}
