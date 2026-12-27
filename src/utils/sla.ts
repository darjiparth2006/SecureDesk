import type { TicketPriority, TicketStatus } from '../types/helpdesk';

export type SlaHealthState = 'ON_TRACK' | 'AT_RISK' | 'BREACHED' | 'MET' | 'PAUSED' | 'UNTRACKED';

export interface SlaStatusResult {
  state: SlaHealthState;
  label: string;
  minutesRemaining: number | null;
  percentElapsed: number | null;
  dueAt: string | null;
}

export const DEFAULT_DEMO_SLA_MINUTES: Record<
  TicketPriority,
  { firstResponseMinutes: number; resolutionMinutes: number; escalationMinutes: number }
> = {
  CRITICAL: { firstResponseMinutes: 15, resolutionMinutes: 60, escalationMinutes: 45 },
  HIGH: { firstResponseMinutes: 60, resolutionMinutes: 240, escalationMinutes: 180 },
  MEDIUM: { firstResponseMinutes: 240, resolutionMinutes: 720, escalationMinutes: 540 },
  LOW: { firstResponseMinutes: 480, resolutionMinutes: 2880, escalationMinutes: 2160 },
};

export function formatMinutesDuration(minutes: number): string {
  const abs = Math.abs(Math.round(minutes));
  if (abs < 60) return `${abs}m`;
  const hours = Math.floor(abs / 60);
  const rem = abs % 60;
  if (hours < 24) return rem === 0 ? `${hours}h` : `${hours}h ${rem}m`;
  const days = Math.floor(hours / 24);
  const remHours = hours % 24;
  return remHours === 0 ? `${days}d` : `${days}d ${remHours}h`;
}

export function computeClientSlaStatus(input: {
  status: TicketStatus;
  priority: TicketPriority;
  createdAt: string;
  dueAt?: string | null;
  resolvedAt?: string | null;
  closedAt?: string | null;
}): SlaStatusResult {
  const dueIso = input.dueAt
    ? input.dueAt
    : new Date(
        new Date(input.createdAt).getTime() +
          DEFAULT_DEMO_SLA_MINUTES[input.priority].resolutionMinutes * 60_000
      ).toISOString();

  const nowMs = Date.now();
  const createdMs = new Date(input.createdAt).getTime();
  const dueMs = new Date(dueIso).getTime();
  const totalWindowMs = Math.max(60_000, dueMs - createdMs);

  if (input.status === 'RESOLVED' || input.status === 'CLOSED') {
    const completionMs = input.resolvedAt
      ? new Date(input.resolvedAt).getTime()
      : input.closedAt
        ? new Date(input.closedAt).getTime()
        : dueMs;
    const met = completionMs <= dueMs;
    return {
      state: met ? 'MET' : 'BREACHED',
      label: met ? 'SLA Met' : 'Resolved Late',
      minutesRemaining: 0,
      percentElapsed: Math.min(
        100,
        Math.max(0, Math.round(((completionMs - createdMs) / totalWindowMs) * 100))
      ),
      dueAt: dueIso,
    };
  }

  if (input.status === 'PENDING' || input.status === 'WAITING') {
    const remainingMin = Math.round((dueMs - nowMs) / 60_000);
    return {
      state: remainingMin < 0 ? 'BREACHED' : 'PAUSED',
      label: remainingMin < 0 ? 'Breached' : 'Paused',
      minutesRemaining: remainingMin,
      percentElapsed: Math.min(
        100,
        Math.max(0, Math.round(((nowMs - createdMs) / totalWindowMs) * 100))
      ),
      dueAt: dueIso,
    };
  }

  const remainingMs = dueMs - nowMs;
  const remainingMin = Math.round(remainingMs / 60_000);
  const ratio = (nowMs - createdMs) / totalWindowMs;
  const percentElapsed = Math.min(100, Math.max(0, Math.round(ratio * 100)));

  if (remainingMs <= 0) {
    return {
      state: 'BREACHED',
      label: 'Breached',
      minutesRemaining: remainingMin,
      percentElapsed: 100,
      dueAt: dueIso,
    };
  }

  if (ratio >= 0.75) {
    return {
      state: 'AT_RISK',
      label: 'At Risk',
      minutesRemaining: remainingMin,
      percentElapsed,
      dueAt: dueIso,
    };
  }

  return {
    state: 'ON_TRACK',
    label: 'On Track',
    minutesRemaining: remainingMin,
    percentElapsed,
    dueAt: dueIso,
  };
}
