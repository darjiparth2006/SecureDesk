import type { Prisma } from '@prisma/client';
import { AppError } from '../utils/apiResponse.ts';
import { buildPaginationMeta, normalizePagination } from '../utils/pagination.ts';
import { requireDatabase } from './databaseService.ts';
import { computeTicketSlaStatus } from './slaService.ts';

export interface NotificationActor {
  id: string;
  organizationId: string;
  roleCode: string;
}

export interface ListNotificationsQuery {
  unreadOnly?: boolean;
  page?: number;
  limit?: number;
}

export async function listUserNotifications(
  actor: NotificationActor,
  query: ListNotificationsQuery
) {
  const prisma = requireDatabase();
  const { page, limit, skip, take } = normalizePagination({
    page: query.page,
    limit: query.limit ?? 20,
  });

  const where: Prisma.NotificationWhereInput = {
    organizationId: actor.organizationId,
    userId: actor.id,
    ...(query.unreadOnly ? { isRead: false } : {}),
  };

  const [items, total, unreadCount] = await Promise.all([
    prisma.notification.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip,
      take,
    }),
    prisma.notification.count({ where }),
    prisma.notification.count({
      where: {
        organizationId: actor.organizationId,
        userId: actor.id,
        isRead: false,
      },
    }),
  ]);

  return {
    items: items.map((n) => ({
      id: n.id,
      type: n.type,
      title: n.title,
      message: n.message,
      relatedEntityType: n.relatedEntityType,
      relatedEntityId: n.relatedEntityId,
      isRead: n.isRead,
      readAt: n.readAt ? n.readAt.toISOString() : null,
      createdAt: n.createdAt.toISOString(),
    })),
    unreadCount,
    pagination: buildPaginationMeta(page, limit, total),
  };
}

export async function getUnreadNotificationCount(actor: NotificationActor) {
  const prisma = requireDatabase();
  const unreadCount = await prisma.notification.count({
    where: {
      organizationId: actor.organizationId,
      userId: actor.id,
      isRead: false,
    },
  });
  return { unreadCount };
}

export async function markNotificationRead(actor: NotificationActor, notificationId: string) {
  const prisma = requireDatabase();
  const existing = await prisma.notification.findFirst({
    where: {
      id: notificationId,
      organizationId: actor.organizationId,
      userId: actor.id,
    },
  });
  if (!existing) {
    throw new AppError(404, 'NOTIFICATION_NOT_FOUND', 'Notification was not found.');
  }

  const updated = existing.isRead
    ? existing
    : await prisma.notification.update({
        where: { id: existing.id },
        data: { isRead: true, readAt: new Date() },
      });

  return {
    id: updated.id,
    isRead: updated.isRead,
    readAt: updated.readAt ? updated.readAt.toISOString() : null,
  };
}

export async function markAllNotificationsRead(actor: NotificationActor) {
  const prisma = requireDatabase();
  const result = await prisma.notification.updateMany({
    where: {
      organizationId: actor.organizationId,
      userId: actor.id,
      isRead: false,
    },
    data: {
      isRead: true,
      readAt: new Date(),
    },
  });
  return { updatedCount: result.count };
}

/**
 * Scans open tickets in the caller's organization and generates SLA_WARNING
 * notifications for assigned technicians and admins without creating duplicates
 * for tickets already warned in the last 6 hours.
 */
export async function scanAndNotifySlaAlerts(actor: NotificationActor) {
  const prisma = requireDatabase();
  const now = new Date();
  const sixHoursAgo = new Date(now.getTime() - 6 * 60 * 60_000);

  const [openTickets, admins] = await Promise.all([
    prisma.ticket.findMany({
      where: {
        organizationId: actor.organizationId,
        status: { in: ['OPEN', 'ASSIGNED', 'IN_PROGRESS'] },
        dueAt: { not: null },
      },
      select: {
        id: true,
        ticketNumber: true,
        subject: true,
        priority: true,
        status: true,
        createdAt: true,
        dueAt: true,
        assigneeId: true,
      },
    }),
    prisma.user.findMany({
      where: {
        organizationId: actor.organizationId,
        isActive: true,
        role: { code: { in: ['ADMIN', 'admin'] } },
      },
      select: { id: true },
    }),
  ]);

  const adminIds = admins.map((a) => a.id);
  let evaluated = 0;
  let alertsTriggered = 0;
  let notificationsCreated = 0;

  for (const ticket of openTickets) {
    evaluated += 1;
    const sla = computeTicketSlaStatus({
      status: ticket.status,
      createdAt: ticket.createdAt,
      dueAt: ticket.dueAt,
      now,
    });
    if (sla.state !== 'AT_RISK' && sla.state !== 'BREACHED') continue;

    alertsTriggered += 1;
    const recipientIds = new Set<string>(adminIds);
    if (ticket.assigneeId) recipientIds.add(ticket.assigneeId);

    const recentExisting = await prisma.notification.findMany({
      where: {
        organizationId: actor.organizationId,
        type: 'SLA_WARNING',
        relatedEntityType: 'Ticket',
        relatedEntityId: ticket.id,
        createdAt: { gte: sixHoursAgo },
      },
      select: { userId: true },
    });
    const alreadyNotified = new Set(recentExisting.map((r) => r.userId));

    const title =
      sla.state === 'BREACHED'
        ? `SLA Breached · ${ticket.ticketNumber}`
        : `SLA At Risk · ${ticket.ticketNumber}`;
    const message =
      sla.state === 'BREACHED'
        ? `${ticket.subject} (${ticket.priority}) has exceeded its SLA target.`
        : `${ticket.subject} (${ticket.priority}) has ${Math.max(0, sla.minutesRemaining ?? 0)} min remaining before SLA breach.`;

    const rowsToCreate = [...recipientIds]
      .filter((uid) => !alreadyNotified.has(uid))
      .map((userId) => ({
        organizationId: actor.organizationId,
        userId,
        type: 'SLA_WARNING' as const,
        title,
        message,
        relatedEntityType: 'Ticket',
        relatedEntityId: ticket.id,
      }));

    if (rowsToCreate.length > 0) {
      await prisma.notification.createMany({ data: rowsToCreate });
      notificationsCreated += rowsToCreate.length;
    }
  }

  return {
    evaluatedTickets: evaluated,
    alertsTriggered,
    notificationsCreated,
    scannedAt: now.toISOString(),
  };
}
