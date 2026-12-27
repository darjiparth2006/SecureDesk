import crypto from 'node:crypto';
import type { Prisma, TicketPriority, TicketStatus } from '@prisma/client';
import { AppError } from '../utils/apiResponse.ts';
import { buildPaginationMeta, normalizePagination } from '../utils/pagination.ts';
import { requireDatabase } from './databaseService.ts';

const PUBLIC_USER_SELECT = {
  id: true,
  employeeCode: true,
  fullName: true,
  email: true,
  jobTitle: true,
  department: { select: { id: true, name: true, code: true } },
  role: { select: { code: true, name: true } },
} satisfies Prisma.UserSelect;

const DEFAULT_SLA_MINUTES: Record<TicketPriority, number> = {
  CRITICAL: 60,
  HIGH: 240,
  MEDIUM: 720,
  LOW: 2880,
};

export const ALLOWED_STATUS_TRANSITIONS: Record<TicketStatus, TicketStatus[]> = {
  OPEN: ['ASSIGNED', 'IN_PROGRESS', 'PENDING', 'WAITING', 'RESOLVED', 'CLOSED'],
  ASSIGNED: ['OPEN', 'IN_PROGRESS', 'PENDING', 'WAITING', 'RESOLVED', 'CLOSED'],
  IN_PROGRESS: ['ASSIGNED', 'PENDING', 'WAITING', 'RESOLVED', 'CLOSED'],
  PENDING: ['IN_PROGRESS', 'WAITING', 'RESOLVED', 'CLOSED'],
  WAITING: ['IN_PROGRESS', 'PENDING', 'RESOLVED', 'CLOSED'],
  RESOLVED: ['OPEN', 'IN_PROGRESS', 'CLOSED'],
  CLOSED: ['OPEN'],
};

export function isValidStatusTransition(from: TicketStatus, to: TicketStatus): boolean {
  if (from === to) return true;
  return ALLOWED_STATUS_TRANSITIONS[from]?.includes(to) ?? false;
}

export const ALLOWED_ATTACHMENT_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'application/pdf',
  'text/plain',
  'text/csv',
  'application/json',
  'application/zip',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
]);

export interface TicketActor {
  id: string;
  organizationId: string;
  roleCode: string;
}

export interface ListTicketsQuery {
  search?: string;
  status?: TicketStatus;
  priority?: TicketPriority;
  category?: string;
  assigneeId?: string;
  requesterId?: string;
  sortBy?: 'createdAt' | 'updatedAt' | 'priority' | 'dueAt';
  sortDir?: 'asc' | 'desc';
  page?: number;
  limit?: number;
}

export interface CreateTicketInput {
  subject: string;
  description: string;
  category: string;
  priority: TicketPriority;
  requesterEmail?: string;
  assetId?: string | null;
  assetTag?: string | null;
  assigneeId?: string | null;
}

export interface UpdateTicketInput {
  subject?: string;
  description?: string;
  category?: string;
  priority?: TicketPriority;
  status?: TicketStatus;
  assetId?: string | null;
  resolutionSummary?: string | null;
  note?: string;
}

function isStaffRole(roleCode: string): boolean {
  const upper = roleCode.toUpperCase();
  return upper === 'ADMIN' || upper === 'TECHNICIAN';
}

function ensureTicketReadAccess(ticket: { requesterId: string }, actor: TicketActor): void {
  if (!isStaffRole(actor.roleCode) && ticket.requesterId !== actor.id) {
    throw new AppError(403, 'FORBIDDEN', 'You do not have permission to view this ticket.');
  }
}

async function generateNextTicketNumber(
  tx: Prisma.TransactionClient,
  organizationId: string
): Promise<string> {
  const latest = await tx.ticket.findFirst({
    where: { organizationId, ticketNumber: { startsWith: 'SD-' } },
    orderBy: { createdAt: 'desc' },
    select: { ticketNumber: true },
  });

  let nextNumber = 1001;
  if (latest?.ticketNumber) {
    const parsed = Number.parseInt(latest.ticketNumber.replace(/^SD-/, ''), 10);
    if (Number.isFinite(parsed) && parsed >= 1000) {
      nextNumber = parsed + 1;
    }
  }
  return `SD-${nextNumber}`;
}

export async function listTickets(actor: TicketActor, query: ListTicketsQuery) {
  const prisma = requireDatabase();
  const { page, limit, skip, take } = normalizePagination(query);

  const where: Prisma.TicketWhereInput = {
    organizationId: actor.organizationId,
  };

  if (!isStaffRole(actor.roleCode)) {
    where.requesterId = actor.id;
  } else {
    if (query.requesterId) where.requesterId = query.requesterId;
    if (query.assigneeId) {
      where.assigneeId = query.assigneeId === 'UNASSIGNED' ? null : query.assigneeId;
    }
  }

  if (query.status) where.status = query.status;
  if (query.priority) where.priority = query.priority;
  if (query.category) where.category = query.category;

  if (query.search) {
    where.OR = [
      { ticketNumber: { contains: query.search, mode: 'insensitive' } },
      { subject: { contains: query.search, mode: 'insensitive' } },
      { description: { contains: query.search, mode: 'insensitive' } },
      { category: { contains: query.search, mode: 'insensitive' } },
      { requester: { fullName: { contains: query.search, mode: 'insensitive' } } },
      { assignee: { fullName: { contains: query.search, mode: 'insensitive' } } },
    ];
  }

  const sortBy = query.sortBy ?? 'createdAt';
  const sortDir = query.sortDir ?? 'desc';
  const orderBy: Prisma.TicketOrderByWithRelationInput = { [sortBy]: sortDir };

  const [items, total] = await Promise.all([
    prisma.ticket.findMany({
      where,
      skip,
      take,
      orderBy,
      include: {
        requester: { select: PUBLIC_USER_SELECT },
        assignee: { select: PUBLIC_USER_SELECT },
        asset: {
          select: { id: true, assetTag: true, deviceName: true, deviceType: true },
        },
        _count: { select: { comments: true, attachments: true } },
      },
    }),
    prisma.ticket.count({ where }),
  ]);

  return {
    items,
    pagination: buildPaginationMeta(page, limit, total),
  };
}

export async function getTicketMetaOptions(actor: TicketActor) {
  const prisma = requireDatabase();
  const staff = isStaffRole(actor.roleCode);

  const [technicians, assets] = await Promise.all([
    staff
      ? prisma.user.findMany({
          where: {
            organizationId: actor.organizationId,
            isActive: true,
            accountStatus: 'ACTIVE',
            OR: [{ isTechnician: true }, { role: { code: { in: ['ADMIN', 'TECHNICIAN'] } } }],
          },
          orderBy: { fullName: 'asc' },
          select: {
            id: true,
            fullName: true,
            employeeCode: true,
            jobTitle: true,
          },
        })
      : Promise.resolve([]),
    prisma.asset.findMany({
      where: staff
        ? { organizationId: actor.organizationId }
        : { organizationId: actor.organizationId, assignedToId: actor.id },
      orderBy: { assetTag: 'asc' },
      take: 100,
      select: {
        id: true,
        assetTag: true,
        deviceName: true,
        deviceType: true,
      },
    }),
  ]);

  return { technicians, assets };
}

export async function getTicketById(actor: TicketActor, ticketId: string) {
  const prisma = requireDatabase();
  const staff = isStaffRole(actor.roleCode);

  const ticket = await prisma.ticket.findFirst({
    where: { id: ticketId, organizationId: actor.organizationId },
    include: {
      requester: { select: PUBLIC_USER_SELECT },
      assignee: { select: PUBLIC_USER_SELECT },
      asset: {
        select: {
          id: true,
          assetTag: true,
          deviceName: true,
          deviceType: true,
          status: true,
          condition: true,
        },
      },
      comments: {
        where: staff ? undefined : { isInternal: false },
        orderBy: { createdAt: 'asc' },
        include: {
          author: { select: PUBLIC_USER_SELECT },
        },
      },
      attachments: {
        orderBy: { createdAt: 'desc' },
        include: {
          uploadedBy: { select: { id: true, fullName: true, email: true } },
        },
      },
      history: {
        orderBy: { createdAt: 'desc' },
        include: {
          actor: { select: { id: true, fullName: true, employeeCode: true } },
        },
      },
    },
  });

  if (!ticket) {
    throw new AppError(404, 'TICKET_NOT_FOUND', 'Ticket was not found in this organization.');
  }

  ensureTicketReadAccess(ticket, actor);
  return ticket;
}

export async function createTicket(
  actor: TicketActor,
  input: CreateTicketInput,
  ipAddress?: string
) {
  const prisma = requireDatabase();
  const staff = isStaffRole(actor.roleCode);

  let requesterId = actor.id;
  if (staff && input.requesterEmail) {
    const foundRequester = await prisma.user.findFirst({
      where: {
        organizationId: actor.organizationId,
        email: input.requesterEmail.toLowerCase(),
      },
      select: { id: true },
    });
    if (!foundRequester) {
      throw new AppError(
        404,
        'REQUESTER_NOT_FOUND',
        `No employee with email "${input.requesterEmail}" was found in this organization.`
      );
    }
    requesterId = foundRequester.id;
  }

  let assetId: string | null = null;
  if (input.assetId) {
    const asset = await prisma.asset.findFirst({
      where: { id: input.assetId, organizationId: actor.organizationId },
      select: { id: true },
    });
    if (!asset) {
      throw new AppError(404, 'ASSET_NOT_FOUND', 'Linked asset was not found.');
    }
    assetId = asset.id;
  } else if (input.assetTag) {
    const asset = await prisma.asset.findFirst({
      where: {
        organizationId: actor.organizationId,
        assetTag: input.assetTag.toUpperCase(),
      },
      select: { id: true },
    });
    if (!asset) {
      throw new AppError(
        404,
        'ASSET_NOT_FOUND',
        `Asset with tag "${input.assetTag}" was not found.`
      );
    }
    assetId = asset.id;
  }

  let assigneeId: string | null = null;
  if (staff && input.assigneeId) {
    const tech = await prisma.user.findFirst({
      where: {
        id: input.assigneeId,
        organizationId: actor.organizationId,
        isActive: true,
      },
      select: { id: true },
    });
    if (!tech) {
      throw new AppError(404, 'TECHNICIAN_NOT_FOUND', 'Assigned technician was not found.');
    }
    assigneeId = tech.id;
  }

  const sla = await prisma.sLAConfiguration.findFirst({
    where: {
      organizationId: actor.organizationId,
      priority: input.priority,
      isActive: true,
    },
    select: { resolutionMinutes: true },
  });
  const resolutionMinutes = sla?.resolutionMinutes ?? DEFAULT_SLA_MINUTES[input.priority];
  const dueAt = new Date(Date.now() + resolutionMinutes * 60_000);

  return prisma.$transaction(async (tx) => {
    const ticketNumber = await generateNextTicketNumber(tx, actor.organizationId);
    const initialStatus: TicketStatus = assigneeId ? 'ASSIGNED' : 'OPEN';

    const ticket = await tx.ticket.create({
      data: {
        organizationId: actor.organizationId,
        ticketNumber,
        subject: input.subject,
        description: input.description,
        category: input.category,
        priority: input.priority,
        status: initialStatus,
        requesterId,
        assigneeId,
        assetId,
        dueAt,
      },
      include: {
        requester: { select: PUBLIC_USER_SELECT },
        assignee: { select: PUBLIC_USER_SELECT },
        asset: { select: { id: true, assetTag: true, deviceName: true, deviceType: true } },
        _count: { select: { comments: true, attachments: true } },
      },
    });

    await tx.ticketHistory.create({
      data: {
        ticketId: ticket.id,
        actorId: actor.id,
        fieldName: 'status',
        oldValue: null,
        newValue: initialStatus,
        note: `Ticket ${ticketNumber} created`,
      },
    });

    await tx.activityLog.create({
      data: {
        organizationId: actor.organizationId,
        actorId: actor.id,
        action: 'TICKET_CREATED',
        entityType: 'Ticket',
        entityId: ticket.id,
        entityLabel: ticket.ticketNumber,
        details: `Created ticket "${ticket.subject}" (${ticket.priority})`,
        ipAddress: ipAddress ?? null,
      },
    });

    if (assigneeId) {
      await tx.notification.create({
        data: {
          organizationId: actor.organizationId,
          userId: assigneeId,
          type: 'TICKET_ASSIGNED',
          title: `Assigned ${ticket.ticketNumber}`,
          message: ticket.subject,
          relatedEntityType: 'Ticket',
          relatedEntityId: ticket.id,
        },
      });
    }

    return ticket;
  });
}

export async function updateTicket(
  actor: TicketActor,
  ticketId: string,
  input: UpdateTicketInput,
  ipAddress?: string
) {
  const prisma = requireDatabase();
  const staff = isStaffRole(actor.roleCode);

  const existing = await prisma.ticket.findFirst({
    where: { id: ticketId, organizationId: actor.organizationId },
  });
  if (!existing) {
    throw new AppError(404, 'TICKET_NOT_FOUND', 'Ticket was not found.');
  }
  ensureTicketReadAccess(existing, actor);

  if (!staff) {
    // Employees may only reopen a resolved/closed ticket or close a resolved ticket
    const allowedEmployeeTransition =
      (input.status === 'OPEN' &&
        (existing.status === 'RESOLVED' || existing.status === 'CLOSED')) ||
      (input.status === 'CLOSED' && existing.status === 'RESOLVED');
    if (
      input.subject !== undefined ||
      input.description !== undefined ||
      input.category !== undefined ||
      input.priority !== undefined ||
      input.assetId !== undefined ||
      input.resolutionSummary !== undefined ||
      (input.status !== undefined && !allowedEmployeeTransition)
    ) {
      throw new AppError(
        403,
        'FORBIDDEN',
        'Employees can only close a resolved ticket or reopen a resolved/closed ticket.'
      );
    }
  }

  if (input.status && !isValidStatusTransition(existing.status, input.status)) {
    throw new AppError(
      400,
      'INVALID_STATUS_TRANSITION',
      `Cannot transition ticket from ${existing.status} to ${input.status}.`
    );
  }

  if (input.assetId !== undefined && input.assetId !== null) {
    const asset = await prisma.asset.findFirst({
      where: { id: input.assetId, organizationId: actor.organizationId },
      select: { id: true },
    });
    if (!asset) {
      throw new AppError(404, 'ASSET_NOT_FOUND', 'Linked asset was not found.');
    }
  }

  const now = new Date();
  const data: Prisma.TicketUpdateInput = {};
  const historyRows: Array<{
    ticketId: string;
    actorId: string;
    fieldName: string;
    oldValue: string | null;
    newValue: string | null;
    note?: string;
  }> = [];

  if (input.subject !== undefined && input.subject !== existing.subject) {
    data.subject = input.subject;
    historyRows.push({
      ticketId: existing.id,
      actorId: actor.id,
      fieldName: 'subject',
      oldValue: existing.subject,
      newValue: input.subject,
    });
  }
  if (input.description !== undefined && input.description !== existing.description) {
    data.description = input.description;
    historyRows.push({
      ticketId: existing.id,
      actorId: actor.id,
      fieldName: 'description',
      oldValue: 'Updated',
      newValue: 'Updated',
      note: 'Ticket description updated',
    });
  }
  if (input.category !== undefined && input.category !== existing.category) {
    data.category = input.category;
    historyRows.push({
      ticketId: existing.id,
      actorId: actor.id,
      fieldName: 'category',
      oldValue: existing.category,
      newValue: input.category,
    });
  }
  if (input.priority !== undefined && input.priority !== existing.priority) {
    data.priority = input.priority;
    if (existing.status !== 'RESOLVED' && existing.status !== 'CLOSED') {
      const sla = await prisma.sLAConfiguration.findFirst({
        where: {
          organizationId: actor.organizationId,
          priority: input.priority,
          isActive: true,
        },
        select: { resolutionMinutes: true },
      });
      const resMinutes = sla?.resolutionMinutes ?? DEFAULT_SLA_MINUTES[input.priority];
      data.dueAt = new Date(existing.createdAt.getTime() + resMinutes * 60_000);
    }
    historyRows.push({
      ticketId: existing.id,
      actorId: actor.id,
      fieldName: 'priority',
      oldValue: existing.priority,
      newValue: input.priority,
    });
  }
  if (input.assetId !== undefined && input.assetId !== existing.assetId) {
    data.asset = input.assetId ? { connect: { id: input.assetId } } : { disconnect: true };
    historyRows.push({
      ticketId: existing.id,
      actorId: actor.id,
      fieldName: 'assetId',
      oldValue: existing.assetId,
      newValue: input.assetId,
    });
  }
  if (input.resolutionSummary !== undefined) {
    data.resolutionSummary = input.resolutionSummary;
  }
  if (input.status !== undefined && input.status !== existing.status) {
    data.status = input.status;
    if (input.status === 'RESOLVED' && !existing.resolvedAt) {
      data.resolvedAt = now;
      data.resolutionMinutes = Math.max(
        1,
        Math.round((now.getTime() - existing.createdAt.getTime()) / 60_000)
      );
    }
    if (input.status === 'CLOSED') {
      data.closedAt = now;
    }
    if (input.status === 'OPEN' && (existing.status === 'RESOLVED' || existing.status === 'CLOSED')) {
      data.resolvedAt = null;
      data.closedAt = null;
    }
    historyRows.push({
      ticketId: existing.id,
      actorId: actor.id,
      fieldName: 'status',
      oldValue: existing.status,
      newValue: input.status,
      note: input.note,
    });
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.ticket.update({
      where: { id: existing.id },
      data,
      include: {
        requester: { select: PUBLIC_USER_SELECT },
        assignee: { select: PUBLIC_USER_SELECT },
        asset: { select: { id: true, assetTag: true, deviceName: true, deviceType: true } },
        _count: { select: { comments: true, attachments: true } },
      },
    });

    if (historyRows.length > 0) {
      await tx.ticketHistory.createMany({ data: historyRows });
    }

    if (input.status && input.status !== existing.status) {
      await tx.activityLog.create({
        data: {
          organizationId: actor.organizationId,
          actorId: actor.id,
          action: 'STATUS_CHANGED',
          entityType: 'Ticket',
          entityId: existing.id,
          entityLabel: existing.ticketNumber,
          details: `Changed ${existing.ticketNumber} status from ${existing.status} to ${input.status}`,
          ipAddress: ipAddress ?? null,
        },
      });

      if (existing.requesterId !== actor.id) {
        await tx.notification.create({
          data: {
            organizationId: actor.organizationId,
            userId: existing.requesterId,
            type: 'TICKET_STATUS_UPDATED',
            title: `${existing.ticketNumber} status updated`,
            message: `Status changed to ${input.status.replaceAll('_', ' ')}.`,
            relatedEntityType: 'Ticket',
            relatedEntityId: existing.id,
          },
        });
      }
    }

    return updated;
  });
}

export async function assignTicket(
  actor: TicketActor,
  ticketId: string,
  assigneeId: string | null,
  note?: string,
  ipAddress?: string
) {
  const prisma = requireDatabase();

  const existing = await prisma.ticket.findFirst({
    where: { id: ticketId, organizationId: actor.organizationId },
    include: { assignee: { select: { id: true, fullName: true } } },
  });
  if (!existing) {
    throw new AppError(404, 'TICKET_NOT_FOUND', 'Ticket was not found.');
  }

  let newAssignee: { id: string; fullName: string } | null = null;
  if (assigneeId) {
    const tech = await prisma.user.findFirst({
      where: {
        id: assigneeId,
        organizationId: actor.organizationId,
        isActive: true,
        accountStatus: 'ACTIVE',
      },
      select: { id: true, fullName: true },
    });
    if (!tech) {
      throw new AppError(404, 'TECHNICIAN_NOT_FOUND', 'Selected technician was not found or inactive.');
    }
    newAssignee = tech;
  }

  const nextStatus: TicketStatus =
    newAssignee && existing.status === 'OPEN' ? 'ASSIGNED' : existing.status;

  return prisma.$transaction(async (tx) => {
    const updated = await tx.ticket.update({
      where: { id: existing.id },
      data: {
        assigneeId: newAssignee?.id ?? null,
        status: nextStatus,
      },
      include: {
        requester: { select: PUBLIC_USER_SELECT },
        assignee: { select: PUBLIC_USER_SELECT },
        asset: { select: { id: true, assetTag: true, deviceName: true, deviceType: true } },
        _count: { select: { comments: true, attachments: true } },
      },
    });

    await tx.ticketHistory.create({
      data: {
        ticketId: existing.id,
        actorId: actor.id,
        fieldName: 'assignee',
        oldValue: existing.assignee?.fullName ?? 'Unassigned',
        newValue: newAssignee?.fullName ?? 'Unassigned',
        note,
      },
    });

    if (nextStatus !== existing.status) {
      await tx.ticketHistory.create({
        data: {
          ticketId: existing.id,
          actorId: actor.id,
          fieldName: 'status',
          oldValue: existing.status,
          newValue: nextStatus,
        },
      });
    }

    await tx.activityLog.create({
      data: {
        organizationId: actor.organizationId,
        actorId: actor.id,
        action: 'TICKET_ASSIGNED',
        entityType: 'Ticket',
        entityId: existing.id,
        entityLabel: existing.ticketNumber,
        details: newAssignee
          ? `Assigned ${existing.ticketNumber} to ${newAssignee.fullName}`
          : `Unassigned ${existing.ticketNumber}`,
        ipAddress: ipAddress ?? null,
      },
    });

    if (newAssignee && newAssignee.id !== actor.id) {
      await tx.notification.create({
        data: {
          organizationId: actor.organizationId,
          userId: newAssignee.id,
          type: 'TICKET_ASSIGNED',
          title: `Assigned ${existing.ticketNumber}`,
          message: existing.subject,
          relatedEntityType: 'Ticket',
          relatedEntityId: existing.id,
        },
      });
    }

    return updated;
  });
}

export async function addTicketComment(
  actor: TicketActor,
  ticketId: string,
  input: { body: string; isInternal: boolean },
  ipAddress?: string
) {
  const prisma = requireDatabase();
  const staff = isStaffRole(actor.roleCode);

  const ticket = await prisma.ticket.findFirst({
    where: { id: ticketId, organizationId: actor.organizationId },
  });
  if (!ticket) {
    throw new AppError(404, 'TICKET_NOT_FOUND', 'Ticket was not found.');
  }
  ensureTicketReadAccess(ticket, actor);

  if (input.isInternal && !staff) {
    throw new AppError(403, 'FORBIDDEN', 'Only technicians and admins can post internal notes.');
  }

  return prisma.$transaction(async (tx) => {
    const comment = await tx.ticketComment.create({
      data: {
        ticketId: ticket.id,
        authorId: actor.id,
        body: input.body,
        isInternal: input.isInternal,
      },
      include: {
        author: { select: PUBLIC_USER_SELECT },
      },
    });

    if (!ticket.firstResponseAt && staff && !input.isInternal) {
      await tx.ticket.update({
        where: { id: ticket.id },
        data: { firstResponseAt: new Date() },
      });
    } else {
      await tx.ticket.update({
        where: { id: ticket.id },
        data: { updatedAt: new Date() },
      });
    }

    await tx.activityLog.create({
      data: {
        organizationId: actor.organizationId,
        actorId: actor.id,
        action: 'COMMENT_ADDED',
        entityType: 'Ticket',
        entityId: ticket.id,
        entityLabel: ticket.ticketNumber,
        details: input.isInternal
          ? `Added internal note on ${ticket.ticketNumber}`
          : `Added reply on ${ticket.ticketNumber}`,
        ipAddress: ipAddress ?? null,
      },
    });

    const recipientId = staff ? ticket.requesterId : ticket.assigneeId;
    if (recipientId && recipientId !== actor.id && !input.isInternal) {
      await tx.notification.create({
        data: {
          organizationId: actor.organizationId,
          userId: recipientId,
          type: 'COMMENT_ADDED',
          title: `New reply on ${ticket.ticketNumber}`,
          message: input.body.slice(0, 140),
          relatedEntityType: 'Ticket',
          relatedEntityId: ticket.id,
        },
      });
    }

    return comment;
  });
}

export async function addTicketAttachmentMetadata(
  actor: TicketActor,
  ticketId: string,
  input: { fileName: string; mimeType: string; sizeBytes: number },
  ipAddress?: string
) {
  const prisma = requireDatabase();

  if (!ALLOWED_ATTACHMENT_MIME_TYPES.has(input.mimeType.toLowerCase())) {
    throw new AppError(
      400,
      'UNSUPPORTED_FILE_TYPE',
      'File type is not permitted. Allowed: images, PDF, text, CSV, JSON, ZIP, DOCX, XLSX.'
    );
  }

  const ticket = await prisma.ticket.findFirst({
    where: { id: ticketId, organizationId: actor.organizationId },
  });
  if (!ticket) {
    throw new AppError(404, 'TICKET_NOT_FOUND', 'Ticket was not found.');
  }
  ensureTicketReadAccess(ticket, actor);

  const safeFileName = input.fileName.replace(/[/\\]/g, '_').slice(0, 160);
  const storageKey = `tickets/${actor.organizationId}/${ticket.id}/${crypto.randomUUID()}-${safeFileName}`;

  return prisma.$transaction(async (tx) => {
    const attachment = await tx.ticketAttachment.create({
      data: {
        ticketId: ticket.id,
        uploadedById: actor.id,
        fileName: safeFileName,
        mimeType: input.mimeType.toLowerCase(),
        sizeBytes: input.sizeBytes,
        storageKey,
      },
      include: {
        uploadedBy: { select: { id: true, fullName: true, email: true } },
      },
    });

    await tx.ticketHistory.create({
      data: {
        ticketId: ticket.id,
        actorId: actor.id,
        fieldName: 'attachment',
        oldValue: null,
        newValue: safeFileName,
        note: 'Attachment metadata recorded',
      },
    });

    await tx.activityLog.create({
      data: {
        organizationId: actor.organizationId,
        actorId: actor.id,
        action: 'ATTACHMENT_UPLOADED',
        entityType: 'Ticket',
        entityId: ticket.id,
        entityLabel: ticket.ticketNumber,
        details: `Recorded attachment "${safeFileName}" on ${ticket.ticketNumber}`,
        ipAddress: ipAddress ?? null,
      },
    });

    return attachment;
  });
}

export async function deleteTicket(
  actor: TicketActor,
  ticketId: string,
  ipAddress?: string
) {
  const prisma = requireDatabase();

  const existing = await prisma.ticket.findFirst({
    where: { id: ticketId, organizationId: actor.organizationId },
    select: { id: true, ticketNumber: true, subject: true },
  });
  if (!existing) {
    throw new AppError(404, 'TICKET_NOT_FOUND', 'Ticket was not found.');
  }

  await prisma.$transaction(async (tx) => {
    await tx.ticket.delete({ where: { id: existing.id } });
    await tx.activityLog.create({
      data: {
        organizationId: actor.organizationId,
        actorId: actor.id,
        action: 'STATUS_CHANGED',
        entityType: 'Ticket',
        entityId: existing.id,
        entityLabel: existing.ticketNumber,
        details: `Deleted ticket ${existing.ticketNumber} ("${existing.subject}")`,
        ipAddress: ipAddress ?? null,
      },
    });
  });

  return { deletedId: existing.id, ticketNumber: existing.ticketNumber };
}
