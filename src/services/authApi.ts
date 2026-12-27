export interface AuthUser {
  id: string;
  organizationId: string;
  organizationName: string;
  employeeCode: string;
  fullName: string;
  email: string;
  jobTitle: string | null;
  roleCode: string;
  roleName: string;
  departmentName: string | null;
  isTechnician: boolean;
  accountStatus: string;
  avatarUrl: string | null;
}

export interface AuthResponseData {
  token: string;
  expiresInSeconds: number;
  user: AuthUser;
}

interface Envelope<T> {
  success: boolean;
  data?: T;
  error?: { code: string; message: string };
}

async function requestJson<T>(
  url: string,
  options: RequestInit
): Promise<{ ok: true; data: T } | { ok: false; status: number; code: string; message: string }> {
  try {
    const response = await fetch(url, {
      ...options,
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        ...(options.headers ?? {}),
      },
    });
    const json = (await response.json()) as Envelope<T>;
    if (response.ok && json.success && json.data) {
      return { ok: true, data: json.data };
    }
    return {
      ok: false,
      status: response.status,
      code: json.error?.code ?? 'REQUEST_FAILED',
      message: json.error?.message ?? 'Unable to complete request.',
    };
  } catch {
    return {
      ok: false,
      status: 0,
      code: 'NETWORK_ERROR',
      message: 'Unable to reach SecureDesk authentication server.',
    };
  }
}

export function loginRequest(email: string, password: string) {
  return requestJson<AuthResponseData>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
}

export function registerRequest(input: { fullName: string; email: string; password: string }) {
  return requestJson<AuthResponseData>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function logoutRequest(token: string) {
  return requestJson<{ message: string }>('/api/auth/logout', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
}

export function fetchMeRequest(token: string) {
  return requestJson<{ user: AuthUser }>('/api/auth/me', {
    method: 'GET',
    headers: { Authorization: `Bearer ${token}` },
  });
}

export function forgotPasswordRequest(email: string) {
  return requestJson<{ message: string }>('/api/auth/password-reset/request', {
    method: 'POST',
    body: JSON.stringify({ email }),
  });
}

export function resetPasswordRequest(token: string, newPassword: string) {
  return requestJson<{ message: string }>('/api/auth/password-reset/confirm', {
    method: 'POST',
    body: JSON.stringify({ token, newPassword }),
  });
}
