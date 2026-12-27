import type { Prisma, TicketStatus } from '@prisma/client';
import { AppError } from '../utils/apiResponse.ts';
import { requireDatabase } from './databaseService.ts';

export type WorkloadStatus = 'AVAILABLE' | 'BUSY' | 'OVERLOADED' | 'UNAVAILABLE';

const ACTIVE_TICKET_STATUSES: TicketStatus[] = [
  'OPEN',
  'ASSIGNED',
  'IN_PROGRESS',
  'PENDING',
  'WAITING',
];

const RESOLVED_TICKET_STATUSES: TicketStatus[] = ['RESOLVED', 'CLOSED'];

export function computeWorkloadMetrics(
  activeTickets: number,
  maxActiveTickets: number,
  isAvailable: boolean
): { utilizationPct: number; workloadStatus: WorkloadStatus } {
  const safeCap = Math.max(1, maxActiveTickets);
  const utilizationPct = Math.min(100, Math.round((activeTickets / safeCap) * 100));
  if (!isAvailable) {
    return { utilizationPct, workloadStatus: 'UNAVAILABLE' };
  }
  if (utilizationPct >= 85) {
    return { utilizationPct, workloadStatus: 'OVERLOADED' };
  }
  if (utilizationPct >= 60) {
    return { utilizationPct, workloadStatus: 'BUSY' };
  }
  return { utilizationPct, workloadStatus: 'AVAILABLE' };
}

export interface TechnicianActor {
  id: string;
  organizationId: string;
  roleCode: string;
}

export interface ListTechniciansQuery {
  search?: string;
  availability?: 'AVAILABLE' | 'UNAVAILABLE';
  workloadStatus?: WorkloadStatus;
}

export interface UpdateTechnicianInput {
  isAvailable?: boolean;
  maxActiveTickets?: number;
}

export interface UpsertSkillInput {
  skillName: string;
  proficiency: 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED' | 'EXPERT';
  yearsOfExp: number;
}

export interface ReassignQueueInput {
  targetTechnicianId: string;
  ticketIds?: string[];
  note?: string;
}

function canEditTechnician(actor: TechnicianActor, targetId: string): boolean {
  return actor.roleCode.toUpperCase() === 'ADMIN' || actor.id === targetId;
}

export async function listTechnicians(actor: TechnicianActor, query: ListTechniciansQuery) {
  const prisma = requireDatabase();

  const where: Prisma.UserWhereInput = {
    organizationId: actor.organizationId,
    isActive: true,
    accountStatus: 'ACTIVE',
    OR: [{ isTechnician: true }, { role: { code: { in: ['ADMIN', 'TECHNICIAN'] } } }],
  };

  if (query.availability === 'AVAILABLE') where.isAvailable = true;
  if (query.availability === 'UNAVAILABLE') where.isAvailable = false;

  const techs = await prisma.user.findMany({
    where,
    orderBy: { fullName: 'asc' },
    select: {
      id: true,
      employeeCode: true,
      fullName: true,
      email: true,
      jobTitle: true,
      location: true,
      isAvailable: true,
      maxActiveTickets: true,
      department: { select: { id: true, name: true, code: true } },
      role: { select: { code: true, name: true } },
      technicianSkills: {
        orderBy: { skillName: 'asc' },
        select: {
          id: true,
          skillName: true,
          proficiency: true,
          yearsOfExp: true,
        },
      },
      assignedTickets: {
        select: {
          status: true,
          resolutionMinutes: true,
        },
      },
    },
  });

  const q = query.search?.trim().toLowerCase() ?? '';

  const mapped = techs.map((tech) => {
    const activeTickets = tech.assignedTickets.filter((t) =>
      ACTIVE_TICKET_STATUSES.includes(t.status)
    ).length;
    const resolvedTicketsList = tech.assignedTickets.filter((t) =>
      RESOLVED_TICKET_STATUSES.includes(t.status)
    );
    const resolvedWithMinutes = resolvedTicketsList.filter(
      (t) => typeof t.resolutionMinutes === 'number' && t.resolutionMinutes > 0
    );
    const avgResolutionHours =
      resolvedWithMinutes.length > 0
        ? Number(
            (
              resolvedWithMinutes.reduce((sum, t) => sum + (t.resolutionMinutes ?? 0), 0) /
              resolvedWithMinutes.length /
              60
            ).toFixed(1)
          )
        : 0;

    const { utilizationPct, workloadStatus } = computeWorkloadMetrics(
      activeTickets,
      tech.maxActiveTickets,
      tech.isAvailable
    );

    return {
      id: tech.id,
      employeeCode: tech.employeeCode,
      fullName: tech.fullName,
      email: tech.email,
      jobTitle: tech.jobTitle,
      location: tech.location,
      isAvailable: tech.isAvailable,
      maxActiveTickets: tech.maxActiveTickets,
      department: tech.department,
      role: tech.role,
      skills: tech.technicianSkills,
      activeTickets,
      resolvedTickets: resolvedTicketsList.length,
      avgResolutionHours,
      utilizationPct,
      workloadStatus,
    };
  });

  return mapped.filter((tech) => {
    if (query.workloadStatus && tech.workloadStatus !== query.workloadStatus) return false;
    if (!q) return true;
    return (
      tech.fullName.toLowerCase().includes(q) ||
      tech.employeeCode.toLowerCase().includes(q) ||
      (tech.jobTitle ?? '').toLowerCase().includes(q) ||
      tech.skills.some((s) => s.skillName.toLowerCase().includes(q))
    );
  });
}

export async function getTechnicianById(actor: TechnicianActor, techId: string) {
  const prisma = requireDatabase();

  const tech = await prisma.user.findFirst({
    where: {
      id: techId,
      organizationId: actor.organizationId,
      OR: [{ isTechnician: true }, { role: { code: { in: ['ADMIN', 'TECHNICIAN'] } } }],
    },
    select: {
      id: true,
      employeeCode: true,
      fullName: true,
      email: true,
      jobTitle: true,
      location: true,
      isAvailable: true,
      maxActiveTickets: true,
      department: { select: { id: true, name: true, code: true } },
      role: { select: { code: true, name: true } },
      technicianSkills: {
        orderBy: { skillName: 'asc' },
        select: {
          id: true,
          skillName: true,
          proficiency: true,
          yearsOfExp: true,
        },
      },
      assignedTickets: {
        orderBy: { updatedAt: 'desc' },
        take: 40,
        select: {
          id: true,
          ticketNumber: true,
          subject: true,
          priority: true,
          status: true,
          resolutionMinutes: true,
          createdAt: true,
          updatedAt: true,
        },
      },
    },
  });

  if (!tech) {
    throw new AppError(404, 'TECHNICIAN_NOT_FOUND', 'Technician was not found in this organization.');
  }

  const activeQueue = tech.assignedTickets.filter((t) =>
    ACTIVE_TICKET_STATUSES.includes(t.status)
  );
  const resolvedList = tech.assignedTickets.filter((t) =>
    RESOLVED_TICKET_STATUSES.includes(t.status)
  );
  const withMins = resolvedList.filter(
    (t) => typeof t.resolutionMinutes === 'number' && t.resolutionMinutes > 0
  );
  const avgResolutionHours =
    withMins.length > 0
      ? Number(
          (
            withMins.reduce((sum, t) => sum + (t.resolutionMinutes ?? 0), 0) /
            withMins.length /
            60
          ).toFixed(1)
        )
      : 0;

  const { utilizationPct, workloadStatus } = computeWorkloadMetrics(
    activeQueue.length,
    tech.maxActiveTickets,
    tech.isAvailable
  );

  return {
    id: tech.id,
    employeeCode: tech.employeeCode,
    fullName: tech.fullName,
    email: tech.email,
    jobTitle: tech.jobTitle,
    location: tech.location,
    isAvailable: tech.isAvailable,
    maxActiveTickets: tech.maxActiveTickets,
    department: tech.department,
    role: tech.role,
    skills: tech.technicianSkills,
    activeTickets: activeQueue.length,
    resolvedTickets: resolvedList.length,
    avgResolutionHours,
    utilizationPct,
    workloadStatus,
    activeQueue,
  };
}

export async function updateTechnicianProfile(
  actor: TechnicianActor,
  techId: string,
  input: UpdateTechnicianInput,
  ipAddress?: string
) {
  if (!canEditTechnician(actor, techId)) {
    throw new AppError(403, 'FORBIDDEN', 'You can only update your own technician profile.');
  }

  const prisma = requireDatabase();
  const existing = await prisma.user.findFirst({
    where: {
      id: techId,
      organizationId: actor.organizationId,
      OR: [{ isTechnician: true }, { role: { code: { in: ['ADMIN', 'TECHNICIAN'] } } }],
    },
    select: { id: true, fullName: true, employeeCode: true, isAvailable: true, maxActiveTickets: true },
  });

  if (!existing) {
    throw new AppError(404, 'TECHNICIAN_NOT_FOUND', 'Technician was not found.');
  }

  if (input.maxActiveTickets !== undefined && actor.roleCode.toUpperCase() !== 'ADMIN') {
    throw new AppError(403, 'FORBIDDEN', 'Only Administrators can change ticket capacity limits.');
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.user.update({
      where: { id: existing.id },
      data: {
        ...(input.isAvailable !== undefined ? { isAvailable: input.isAvailable } : {}),
        ...(input.maxActiveTickets !== undefined
          ? { maxActiveTickets: input.maxActiveTickets }
          : {}),
      },
      select: {
        id: true,
        employeeCode: true,
        fullName: true,
        isAvailable: true,
        maxActiveTickets: true,
      },
    });

    await tx.activityLog.create({
      data: {
        organizationId: actor.organizationId,
        actorId: actor.id,
        action: 'USER_UPDATED',
        entityType: 'User',
        entityId: existing.id,
        entityLabel: existing.employeeCode,
        details: `Updated technician settings for ${existing.fullName}`,
        ipAddress: ipAddress ?? null,
      },
    });

    return updated;
  });
}

export async function addTechnicianSkill(
  actor: TechnicianActor,
  techId: string,
  input: UpsertSkillInput,
  ipAddress?: string
) {
  if (!canEditTechnician(actor, techId)) {
    throw new AppError(403, 'FORBIDDEN', 'You can only manage skills on your own profile.');
  }

  const prisma = requireDatabase();
  const tech = await prisma.user.findFirst({
    where: {
      id: techId,
      organizationId: actor.organizationId,
      OR: [{ isTechnician: true }, { role: { code: { in: ['ADMIN', 'TECHNICIAN'] } } }],
    },
    select: { id: true, fullName: true, employeeCode: true },
  });

  if (!tech) {
    throw new AppError(404, 'TECHNICIAN_NOT_FOUND', 'Technician was not found.');
  }

  return prisma.$transaction(async (tx) => {
    const skill = await tx.technicianSkill.upsert({
      where: {
        userId_skillName: {
          userId: tech.id,
          skillName: input.skillName,
        },
      },
      update: {
        proficiency: input.proficiency,
        yearsOfExp: input.yearsOfExp,
      },
      create: {
        userId: tech.id,
        skillName: input.skillName,
        proficiency: input.proficiency,
        yearsOfExp: input.yearsOfExp,
      },
      select: {
        id: true,
        skillName: true,
        proficiency: true,
        yearsOfExp: true,
      },
    });

    await tx.activityLog.create({
      data: {
        organizationId: actor.organizationId,
        actorId: actor.id,
        action: 'USER_UPDATED',
        entityType: 'User',
        entityId: tech.id,
        entityLabel: tech.employeeCode,
        details: `Added/updated skill "${skill.skillName}" for ${tech.fullName}`,
        ipAddress: ipAddress ?? null,
      },
    });

    return skill;
  });
}

export async function removeTechnicianSkill(
  actor: TechnicianActor,
  techId: string,
  skillId: string
) {
  if (!canEditTechnician(actor, techId)) {
    throw new AppError(403, 'FORBIDDEN', 'You can only manage skills on your own profile.');
  }

  const prisma = requireDatabase();
  const skill = await prisma.technicianSkill.findFirst({
    where: {
      id: skillId,
      userId: techId,
      user: { organizationId: actor.organizationId },
    },
    select: { id: true },
  });

  if (!skill) {
    throw new AppError(404, 'SKILL_NOT_FOUND', 'Skill entry was not found.');
  }

  await prisma.technicianSkill.delete({ where: { id: skill.id } });
  return { deletedId: skill.id };
}

export async function reassignTechnicianTickets(
  actor: TechnicianActor,
  fromTechId: string,
  input: ReassignQueueInput,
  ipAddress?: string
) {
  if (fromTechId === input.targetTechnicianId) {
    throw new AppError(400, 'INVALID_REASSIGNMENT', 'Target technician must be different.');
  }

  const prisma = requireDatabase();
  const [sourceTech, targetTech] = await Promise.all([
    prisma.user.findFirst({
      where: { id: fromTechId, organizationId: actor.organizationId },
      select: { id: true, fullName: true },
    }),
    prisma.user.findFirst({
      where: {
        id: input.targetTechnicianId,
        organizationId: actor.organizationId,
        isActive: true,
        accountStatus: 'ACTIVE',
      },
      select: { id: true, fullName: true },
    }),
  ]);

  if (!sourceTech) {
    throw new AppError(404, 'TECHNICIAN_NOT_FOUND', 'Source technician was not found.');
  }
  if (!targetTech) {
    throw new AppError(404, 'TECHNICIAN_NOT_FOUND', 'Target technician was not found or inactive.');
  }

  const ticketsToMove = await prisma.ticket.findMany({
    where: {
      organizationId: actor.organizationId,
      assigneeId: sourceTech.id,
      status: { in: ACTIVE_TICKET_STATUSES },
      ...(input.ticketIds && input.ticketIds.length > 0 ? { id: { in: input.ticketIds } } : {}),
    },
    select: { id: true, ticketNumber: true, subject: true },
  });

  if (ticketsToMove.length === 0) {
    return { reassignedCount: 0, ticketNumbers: [] as string[] };
  }

  await prisma.$transaction(async (tx) => {
    const ids = ticketsToMove.map((t) => t.id);
    await tx.ticket.updateMany({
      where: { id: { in: ids } },
      data: { assigneeId: targetTech.id },
    });

    await tx.ticketHistory.createMany({
      data: ticketsToMove.map((t) => ({
        ticketId: t.id,
        actorId: actor.id,
        fieldName: 'assignee',
        oldValue: sourceTech.fullName,
        newValue: targetTech.fullName,
        note: input.note ?? 'Bulk queue reassignment',
      })),
    });

    await tx.activityLog.create({
      data: {
        organizationId: actor.organizationId,
        actorId: actor.id,
        action: 'TICKET_ASSIGNED',
        entityType: 'Ticket',
        entityId: targetTech.id,
        entityLabel: targetTech.fullName,
        details: `Reassigned ${ticketsToMove.length} active ticket(s) from ${sourceTech.fullName} to ${targetTech.fullName}`,
        ipAddress: ipAddress ?? null,
      },
    });

    await tx.notification.create({
      data: {
        organizationId: actor.organizationId,
        userId: targetTech.id,
        type: 'TICKET_ASSIGNED',
        title: `${ticketsToMove.length} ticket(s) reassigned to you`,
        message: `Transferred from ${sourceTech.fullName}'s active queue.`,
        relatedEntityType: 'User',
        relatedEntityId: targetTech.id,
      },
    });
  });

  return {
    reassignedCount: ticketsToMove.length,
    ticketNumbers: ticketsToMove.map((t) => t.ticketNumber),
  };
}
