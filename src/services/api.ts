import type { ApiHealthResponse, DbHealthResponse } from '../types/helpdesk';

interface StandardApiEnvelope<T> {
  success: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
  };
}

export async function fetchApiHealth(): Promise<ApiHealthResponse | null> {
  try {
    const response = await fetch('/api/health', {
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) return null;
    const json = (await response.json()) as StandardApiEnvelope<ApiHealthResponse>;
    return json.data ?? null;
  } catch {
    return null;
  }
}

export async function fetchDbHealth(): Promise<DbHealthResponse> {
  try {
    const response = await fetch('/api/db/health', {
      headers: { Accept: 'application/json' },
    });
    const json = (await response.json()) as StandardApiEnvelope<DbHealthResponse>;
    if (json.data) {
      return json.data;
    }
    return {
      configured: false,
      connected: false,
      status: 'not_configured',
      provider: 'postgresql',
      orm: 'prisma',
      message: 'Database health endpoint returned an unexpected format.',
    };
  } catch {
    return {
      configured: false,
      connected: false,
      status: 'connection_error',
      provider: 'postgresql',
      orm: 'prisma',
      message: 'Unable to reach SecureDesk backend API.',
    };
  }
}

export async function probeDatabaseEndpoint(endpoint: string): Promise<{
  ok: boolean;
  status: number;
  code?: string;
  message: string;
}> {
  try {
    const response = await fetch(endpoint, {
      headers: { Accept: 'application/json' },
    });
    const json = (await response.json()) as StandardApiEnvelope<unknown>;
    if (response.ok && json.success) {
      return {
        ok: true,
        status: response.status,
        message: 'Live records fetched from PostgreSQL.',
      };
    }
    return {
      ok: false,
      status: response.status,
      code: json.error?.code,
      message: json.error?.message ?? 'Database endpoint unavailable.',
    };
  } catch {
    return {
      ok: false,
      status: 0,
      message: 'Network error while contacting API.',
    };
  }
}
