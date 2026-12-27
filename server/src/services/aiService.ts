import { GoogleGenAI } from '@google/genai';
import { env } from '../config/env.ts';
import { AppError } from '../utils/apiResponse.ts';
import { logger } from '../utils/logger.ts';

const GEMINI_MODEL = 'gemini-helium';
const AI_REQUEST_TIMEOUT_MS = 25_000;

let cachedClient: GoogleGenAI | null = null;

async function withAiTimeout<T>(promise: Promise<T>): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(
            new AppError(
              504,
              'AI_TIMEOUT',
              'Gemini AI took too long to respond. Please try again in a moment.'
            )
          );
        }, AI_REQUEST_TIMEOUT_MS);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function getGeminiClient(): GoogleGenAI {
  if (!env.hasGeminiApiKey) {
    throw new AppError(
      503,
      'AI_NOT_CONFIGURED',
      'Gemini AI is not configured on this server. Check your Settings > Secrets configuration.'
    );
  }
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        timeout: 20000,
        headers: { 'User-Agent': 'aistudio-build' },
      },
    });
  }
  return cachedClient;
}

function handleGeminiError(error: unknown): never {
  const status = (error as { status?: number })?.status;
  const rawMessage = error instanceof Error ? error.message : 'Unexpected Gemini API error.';
  logger.error('Gemini API request failed', { status, error: rawMessage });

  if (status === 400 || status === 403) {
    throw new AppError(
      502,
      'AI_AUTH_OR_REQUEST_ERROR',
      'Unable to authenticate or process the Gemini AI request. Please verify the API key in Settings > Secrets.'
    );
  }
  if (status === 429) {
    throw new AppError(
      429,
      'AI_QUOTA_EXCEEDED',
      'Gemini AI rate limit or quota reached. Please wait a moment and try again.'
    );
  }
  if (status === 404) {
    throw new AppError(
      502,
      'AI_MODEL_NOT_FOUND',
      `Configured model "${GEMINI_MODEL}" was not found by the Gemini API.`
    );
  }
  throw new AppError(
    502,
    'AI_UPSTREAM_ERROR',
    'Gemini AI service returned an error. Please try again shortly.'
  );
}

export interface TicketCommentContext {
  authorName: string;
  body: string;
  isInternal?: boolean;
}

export interface TicketAnalysisResult {
  summary: string;
  suggestedPriority: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  priorityRationale: string;
  suggestedCategory: string;
  troubleshootingSteps: string[];
  model: string;
}

function formatTicketContext(input: {
  ticketNumber?: string;
  subject: string;
  description: string;
  category?: string;
  comments?: TicketCommentContext[];
}): string {
  const parts: string[] = [];
  if (input.ticketNumber) parts.push(`Ticket Number: ${input.ticketNumber}`);
  if (input.category) parts.push(`Current Category: ${input.category}`);
  parts.push(`Subject: ${input.subject}`);
  parts.push(`Description:\n${input.description}`);
  if (input.comments && input.comments.length > 0) {
    const formatted = input.comments
      .slice(-8)
      .map((c) => `- ${c.authorName}${c.isInternal ? ' [Internal]' : ''}: ${c.body}`)
      .join('\n');
    parts.push(`Recent Comments:\n${formatted}`);
  }
  return parts.join('\n\n');
}

export async function analyzeTicketWithAi(input: {
  ticketNumber?: string;
  subject: string;
  description: string;
  category?: string;
  comments?: TicketCommentContext[];
}): Promise<TicketAnalysisResult> {
  const ai = getGeminiClient();

  try {
    const interaction = await withAiTimeout(
      ai.interactions.create({
      model: GEMINI_MODEL,
      system_instruction:
        'You are a senior IT service desk triage engineer for an enterprise SaaS helpdesk called SecureDesk. Analyze the support ticket concisely and accurately. Choose suggestedCategory from: Hardware Support, Network & VPN, Identity & Access, Software Licensing, Infrastructure, Peripherals. Choose suggestedPriority from: LOW, MEDIUM, HIGH, CRITICAL. Provide 3 to 5 practical, safe diagnostic steps.',
      input: formatTicketContext(input),
      generation_config: { thinking_level: 'minimal' },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            summary: { type: 'string', description: 'Concise 1-2 sentence triage summary.' },
            suggestedPriority: {
              type: 'string',
              enum: ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'],
            },
            priorityRationale: {
              type: 'string',
              description: 'Brief 1-sentence reason for the priority rating.',
            },
            suggestedCategory: { type: 'string' },
            troubleshootingSteps: {
              type: 'array',
              items: { type: 'string' },
              description: '3 to 5 concrete diagnostic steps for the IT technician.',
            },
          },
          required: [
            'summary',
            'suggestedPriority',
            'priorityRationale',
            'suggestedCategory',
            'troubleshootingSteps',
          ],
        },
      },
    })
    );

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      throw new AppError(502, 'AI_EMPTY_RESPONSE', 'Gemini AI returned an empty analysis.');
    }

    const parsed = JSON.parse(rawText) as Omit<TicketAnalysisResult, 'model'>;
    return {
      ...parsed,
      model: GEMINI_MODEL,
    };
  } catch (error) {
    if (error instanceof AppError) throw error;
    handleGeminiError(error);
  }
}

export async function draftTicketReplyWithAi(input: {
  ticketNumber?: string;
  subject: string;
  description: string;
  category?: string;
  comments?: TicketCommentContext[];
  tone: 'helpful' | 'technical' | 'concise';
}): Promise<{ draft: string; model: string }> {
  const ai = getGeminiClient();

  const toneInstruction =
    input.tone === 'technical'
      ? 'Write with precise technical detail suitable for an engineering employee.'
      : input.tone === 'concise'
        ? 'Write a brief, direct update in 2 to 4 short sentences.'
        : 'Write a warm, calm, reassuring enterprise IT support reply.';

  try {
    const interaction = await withAiTimeout(
      ai.interactions.create({
        model: GEMINI_MODEL,
        system_instruction: `You are an IT support engineer replying to an employee inside SecureDesk. ${toneInstruction} Never invent ticket IDs, passwords, or internal URLs. Return only the plain-text reply body ready to send (no subject line, no markdown fences).`,
        input: formatTicketContext(input),
        generation_config: { thinking_level: 'minimal' },
        store: false,
      })
    );

    const draft = interaction.output_text?.trim();
    if (!draft) {
      throw new AppError(502, 'AI_EMPTY_RESPONSE', 'Gemini AI returned an empty reply draft.');
    }

    return { draft, model: GEMINI_MODEL };
  } catch (error) {
    if (error instanceof AppError) throw error;
    handleGeminiError(error);
  }
}

export async function summarizeTicketHandoffWithAi(input: {
  ticketNumber?: string;
  subject: string;
  description: string;
  category?: string;
  comments?: TicketCommentContext[];
}): Promise<{ handoffSummary: string; nextAction: string; model: string }> {
  const ai = getGeminiClient();

  try {
    const interaction = await withAiTimeout(
      ai.interactions.create({
      model: GEMINI_MODEL,
      system_instruction:
        'You prepare internal IT shift handoff notes for SecureDesk technicians. Produce a crisp status summary of what has happened so far and one concrete next recommended action.',
      input: formatTicketContext(input),
      generation_config: { thinking_level: 'minimal' },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            handoffSummary: {
              type: 'string',
              description: '2-3 sentence summary of issue and work done so far.',
            },
            nextAction: {
              type: 'string',
              description: 'One concrete next step for the incoming technician.',
            },
          },
          required: ['handoffSummary', 'nextAction'],
        },
      },
    })
    );

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      throw new AppError(502, 'AI_EMPTY_RESPONSE', 'Gemini AI returned an empty summary.');
    }

    const parsed = JSON.parse(rawText) as { handoffSummary: string; nextAction: string };
    return {
      ...parsed,
      model: GEMINI_MODEL,
    };
  } catch (error) {
    if (error instanceof AppError) throw error;
    handleGeminiError(error);
  }
}
