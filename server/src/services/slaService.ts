import type { TicketPriority, TicketStatus } from '@prisma/client';
import { AppError } from '../utils/apiResponse.ts';
import { requireDatabase } from './databaseService.ts';

export interface SlaActor {
  id: string;
  organizationId: string;
  roleCode: string;
}

export interface DefaultSlaTarget {
  priority: TicketPriority;
  firstResponseMinutes: number;
  resolutionMinutes: number;
  escalationMinutes: number;
  isActive: boolean;
}

export const DEFAULT_SLA_POLICIES: Record<TicketPriority, DefaultSlaTarget> = {
  CRITICAL: {
    priority: 'CRITICAL',
    firstResponseMinutes: 15,
    resolutionMinutes: 60,
    escalationMinutes: 45,
    isActive: true,
  },
  HIGH: {
    priority: 'HIGH',
    firstResponseMinutes: 60,
    resolutionMinutes: 240,
    escalationMinutes: 180,
    isActive: true,
  },
  MEDIUM: {
    priority: 'MEDIUM',
    firstResponseMinutes: 240,
    resolutionMinutes: 720,
    escalationMinutes: 540,
    isActive: true,
  },
  LOW: {
    priority: 'LOW',
    firstResponseMinutes: 480,
    resolutionMinutes: 2880,
    escalationMinutes: 2160,
    isActive: true,
  },
};

export const SLA_PRIORITY_ORDER: TicketPriority[] = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'];

export type SlaHealthState = 'ON_TRACK' | 'AT_RISK' | 'BREACHED' | 'MET' | 'PAUSED' | 'UNTRACKED';

export interface ComputedSlaStatus {
  state: SlaHealthState;
  label: string;
  minutesRemaining: number | null;
  percentElapsed: number | null;
  dueAt: string | null;
}

const AT_RISK_THRESHOLD_RATIO = 0.75;

/**
 * Pure SLA status calculator used across ticket listings, dashboard widgets,
 * and escalation warning scans.
 */
export function computeTicketSlaStatus(input: {
  status: TicketStatus | string;
  createdAt: Date | string;
  dueAt: Date | string | null;
  resolvedAt?: Date | string | null;
  closedAt?: Date | string | null;
  now?: Date;
}): ComputedSlaStatus {
  if (!input.dueAt) {
    return {
      state: 'UNTRACKED',
      label: 'No SLA',
      minutesRemaining: null,
      percentElapsed: null,
      dueAt: null,
    };
  }

  const now = input.now ?? new Date();
  const createdMs = new Date(input.createdAt).getTime();
  const dueMs = new Date(input.dueAt).getTime();
  const totalWindowMs = Math.max(60_000, dueMs - createdMs);
  const dueIso = new Date(dueMs).toISOString();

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
      percentElapsed: Math.min(100, Math.max(0, Math.round(((completionMs - createdMs) / totalWindowMs) * 100))),
      dueAt: dueIso,
    };
  }

  if (input.status === 'PENDING' || input.status === 'WAITING') {
    const remainingMin = Math.round((dueMs - now.getTime()) / 60_000);
    const elapsedPct = Math.min(100, Math.max(0, Math.round(((now.getTime() - createdMs) / totalWindowMs) * 100)));
    return {
      state: remainingMin < 0 ? 'BREACHED' : 'PAUSED',
      label: remainingMin < 0 ? 'Breached' : 'Paused',
      minutesRemaining: remainingMin,
      percentElapsed: elapsedPct,
      dueAt: dueIso,
    };
  }

  const remainingMs = dueMs - now.getTime();
  const remainingMin = Math.round(remainingMs / 60_000);
  const elapsedRatio = (now.getTime() - createdMs) / totalWindowMs;
  const elapsedPct = Math.min(100, Math.max(0, Math.round(elapsedRatio * 100)));

  if (remainingMs <= 0) {
    return {
      state: 'BREACHED',
      label: 'Breached',
      minutesRemaining: remainingMin,
      percentElapsed: 100,
      dueAt: dueIso,
    };
  }

  if (elapsedRatio >= AT_RISK_THRESHOLD_RATIO) {
    return {
      state: 'AT_RISK',
      label: 'At Risk',
      minutesRemaining: remainingMin,
      percentElapsed: elapsedPct,
      dueAt: dueIso,
    };
  }

  return {
    state: 'ON_TRACK',
    label: 'On Track',
    minutesRemaining: remainingMin,
    percentElapsed: elapsedPct,
    dueAt: dueIso,
  };
}

export async function listSlaConfigurations(organizationId: string) {
  const prisma = requireDatabase();
  const existing = await prisma.sLAConfiguration.findMany({
    where: { organizationId },
    orderBy: { priority: 'asc' },
  });

  const byPriority = new Map(existing.map((row) => [row.priority, row]));
  return SLA_PRIORITY_ORDER.map((priority) => {
    const found = byPriority.get(priority);
    if (found) {
      return {
        id: found.id,
        priority: found.priority,
        firstResponseMinutes: found.firstResponseMinutes,
        resolutionMinutes: found.resolutionMinutes,
        escalationMinutes: found.escalationMinutes,
        isActive: found.isActive,
        updatedAt: found.updatedAt.toISOString(),
        isDefault: false,
      };
    }
    const def = DEFAULT_SLA_POLICIES[priority];
    return {
      id: null,
      priority: def.priority,
      firstResponseMinutes: def.firstResponseMinutes,
      resolutionMinutes: def.resolutionMinutes,
      escalationMinutes: def.escalationMinutes,
      isActive: def.isActive,
      updatedAt: null,
      isDefault: true,
    };
  });
}

export interface UpsertSlaInput {
  firstResponseMinutes: number;
  resolutionMinutes: number;
  escalationMinutes: number;
  isActive: boolean;
}

export async function upsertSlaConfiguration(
  actor: SlaActor,
  priority: TicketPriority,
  input: UpsertSlaInput,
  ipAddress?: string
) {
  if (input.firstResponseMinutes > input.resolutionMinutes) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'First response target cannot exceed the resolution target.'
    );
  }
  if (input.escalationMinutes > input.resolutionMinutes) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'Escalation threshold cannot exceed the resolution target.'
    );
  }

  const prisma = requireDatabase();
  return prisma.$transaction(async (tx) => {
    const saved = await tx.sLAConfiguration.upsert({
      where: {
        organizationId_priority: {
          organizationId: actor.organizationId,
          priority,
        },
      },
      update: {
        firstResponseMinutes: input.firstResponseMinutes,
        resolutionMinutes: input.resolutionMinutes,
        escalationMinutes: input.escalationMinutes,
        isActive: input.isActive,
      },
      create: {
        organizationId: actor.organizationId,
        priority,
        firstResponseMinutes: input.firstResponseMinutes,
        resolutionMinutes: input.resolutionMinutes,
        escalationMinutes: input.escalationMinutes,
        isActive: input.isActive,
      },
    });

    await tx.activityLog.create({
      data: {
        organizationId: actor.organizationId,
        actorId: actor.id,
        action: 'SETTINGS_UPDATED',
        entityType: 'SLAConfiguration',
        entityId: saved.id,
        entityLabel: `SLA-${priority}`,
        details: `Updated ${priority} SLA (FR: ${saved.firstResponseMinutes}m, Res: ${saved.resolutionMinutes}m, Esc: ${saved.escalationMinutes}m, Active: ${saved.isActive})`,
        ipAddress: ipAddress ?? null,
      },
    });

    return {
      id: saved.id,
      priority: saved.priority,
      firstResponseMinutes: saved.firstResponseMinutes,
      resolutionMinutes: saved.resolutionMinutes,
      escalationMinutes: saved.escalationMinutes,
      isActive: saved.isActive,
      updatedAt: saved.updatedAt.toISOString(),
      isDefault: false,
    };
  });
}

export async function getSlaComplianceSummary(organizationId: string) {
  const prisma = requireDatabase();
  const tickets = await prisma.ticket.findMany({
    where: { organizationId },
    select: {
      id: true,
      ticketNumber: true,
      subject: true,
      priority: true,
      status: true,
      createdAt: true,
      dueAt: true,
      resolvedAt: true,
      closedAt: true,
      assignee: { select: { id: true, fullName: true } },
    },
    orderBy: { dueAt: 'asc' },
  });

  const now = new Date();
  let onTrack = 0;
  let atRisk = 0;
  let breached = 0;
  let met = 0;
  let paused = 0;
  const activeAlerts: Array<{
    ticketId: string;
    ticketNumber: string;
    subject: string;
    priority: TicketPriority;
    status: TicketStatus;
    assigneeName: string | null;
    sla: ComputedSlaStatus;
  }> = [];

  for (const t of tickets) {
    const sla = computeTicketSlaStatus({
      status: t.status,
      createdAt: t.createdAt,
      dueAt: t.dueAt,
      resolvedAt: t.resolvedAt,
      closedAt: t.closedAt,
      now,
    });

    if (sla.state === 'ON_TRACK') onTrack += 1;
    else if (sla.state === 'AT_RISK') atRisk += 1;
    else if (sla.state === 'BREACHED') breached += 1;
    else if (sla.state === 'MET') met += 1;
    else if (sla.state === 'PAUSED') paused += 1;

    if (
      (sla.state === 'AT_RISK' || sla.state === 'BREACHED') &&
      t.status !== 'RESOLVED' &&
      t.status !== 'CLOSED'
    ) {
      activeAlerts.push({
        ticketId: t.id,
        ticketNumber: t.ticketNumber,
        subject: t.subject,
        priority: t.priority,
        status: t.status,
        assigneeName: t.assignee?.fullName ?? null,
        sla,
      });
    }
  }

  const totalMeasured = onTrack + atRisk + breached + met + paused;
  const compliantCount = onTrack + met + paused;
  const complianceRate =
    totalMeasured > 0 ? Math.round((compliantCount / totalMeasured) * 100) : 100;

  return {
    summary: {
      totalTickets: tickets.length,
      onTrack,
      atRisk,
      breached,
      met,
      paused,
      complianceRate,
    },
    activeAlerts: activeAlerts.slice(0, 20),
    evaluatedAt: now.toISOString(),
  };
}
