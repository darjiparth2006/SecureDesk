import type { TicketPriority } from '../types/helpdesk';

export interface TicketAiCommentInput {
  authorName: string;
  body: string;
  isInternal?: boolean;
}

export interface TicketAiAnalysis {
  summary: string;
  suggestedPriority: TicketPriority;
  priorityRationale: string;
  suggestedCategory: string;
  troubleshootingSteps: string[];
  model: string;
}

export interface TicketAiHandoff {
  handoffSummary: string;
  nextAction: string;
  model: string;
}

interface Envelope<T> {
  success: boolean;
  data?: T;
  error?: { code: string; message: string };
}

async function postAi<T>(
  url: string,
  token: string | null,
  body: unknown
): Promise<{ ok: true; data: T } | { ok: false; code: string; message: string }> {
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(body),
    });
    const json = (await response.json()) as Envelope<T>;
    if (response.ok && json.success && json.data !== undefined) {
      return { ok: true, data: json.data };
    }
    return {
      ok: false,
      code: json.error?.code ?? 'AI_REQUEST_FAILED',
      message: json.error?.message ?? 'Unable to generate AI assistance.',
    };
  } catch {
    return {
      ok: false,
      code: 'NETWORK_ERROR',
      message: 'Unable to reach SecureDesk AI service.',
    };
  }
}

export function analyzeTicketAiApi(
  token: string | null,
  payload: {
    ticketNumber?: string;
    subject: string;
    description: string;
    category?: string;
    comments?: TicketAiCommentInput[];
  }
) {
  return postAi<TicketAiAnalysis>('/api/ai/analyze-ticket', token, payload);
}

export function draftTicketReplyAiApi(
  token: string | null,
  payload: {
    ticketNumber?: string;
    subject: string;
    description: string;
    category?: string;
    comments?: TicketAiCommentInput[];
    tone: 'helpful' | 'technical' | 'concise';
  }
) {
  return postAi<{ draft: string; model: string }>('/api/ai/draft-reply', token, payload);
}

export function summarizeTicketHandoffAiApi(
  token: string | null,
  payload: {
    ticketNumber?: string;
    subject: string;
    description: string;
    category?: string;
    comments?: TicketAiCommentInput[];
  }
) {
  return postAi<TicketAiHandoff>('/api/ai/summarize-ticket', token, payload);
}
