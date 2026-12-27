import type { ActivityAction, Prisma } from '@prisma/client';
import { buildPaginationMeta, normalizePagination } from '../utils/pagination.ts';
import { requireDatabase } from './databaseService.ts';
import { buildCsvDocument } from './reportService.ts';

export interface ActivityQueryInput {
  search?: string;
  action?: ActivityAction;
  entityType?: string;
  fromDate?: string;
  toDate?: string;
  page?: number;
  limit?: number;
}

function buildActivityWhere(
  organizationId: string,
  filters: ActivityQueryInput
): Prisma.ActivityLogWhereInput {
  const where: Prisma.ActivityLogWhereInput = { organizationId };

  if (filters.action) where.action = filters.action;
  if (filters.entityType) where.entityType = filters.entityType;

  if (filters.fromDate || filters.toDate) {
    where.createdAt = {
      ...(filters.fromDate ? { gte: new Date(`${filters.fromDate}T00:00:00.000Z`) } : {}),
      ...(filters.toDate ? { lte: new Date(`${filters.toDate}T23:59:59.999Z`) } : {}),
    };
  }

  if (filters.search) {
    where.OR = [
      { entityLabel: { contains: filters.search, mode: 'insensitive' } },
      { details: { contains: filters.search, mode: 'insensitive' } },
      { actor: { fullName: { contains: filters.search, mode: 'insensitive' } } },
      { actor: { email: { contains: filters.search, mode: 'insensitive' } } },
    ];
  }

  return where;
}

export async function listAuditLogs(organizationId: string, filters: ActivityQueryInput) {
  const prisma = requireDatabase();
  const { page, limit, skip, take } = normalizePagination({
    page: filters.page,
    limit: filters.limit ?? 25,
  });

  const where = buildActivityWhere(organizationId, filters);

  const [items, total] = await Promise.all([
    prisma.activityLog.findMany({
      where,
      skip,
      take,
      orderBy: { createdAt: 'desc' },
      include: {
        actor: {
          select: { id: true, fullName: true, email: true, role: { select: { name: true } } },
        },
      },
    }),
    prisma.activityLog.count({ where }),
  ]);

  return {
    items: items.map((row) => ({
      id: row.id,
      action: row.action,
      entityType: row.entityType,
      entityId: row.entityId,
      entityLabel: row.entityLabel,
      details: row.details ?? '',
      ipAddress: row.ipAddress ?? null,
      createdAt: row.createdAt.toISOString(),
      actor: row.actor
        ? {
            id: row.actor.id,
            fullName: row.actor.fullName,
            email: row.actor.email,
            roleName: row.actor.role.name,
          }
        : null,
    })),
    pagination: buildPaginationMeta(page, limit, total),
  };
}

export async function exportAuditLogs(
  organizationId: string,
  filters: Omit<ActivityQueryInput, 'page' | 'limit'>,
  format: 'csv' | 'json'
) {
  const prisma = requireDatabase();
  const where = buildActivityWhere(organizationId, filters);
  const rows = await prisma.activityLog.findMany({
    where,
    take: 1000,
    orderBy: { createdAt: 'desc' },
    include: {
      actor: {
        select: { fullName: true, email: true, role: { select: { name: true } } },
      },
    },
  });

  if (format === 'json') {
    return {
      contentType: 'application/json; charset=utf-8',
      filename: 'securedesk-audit-logs.json',
      body: JSON.stringify(
        rows.map((r) => ({
          id: r.id,
          timestamp: r.createdAt.toISOString(),
          actorName: r.actor?.fullName ?? 'System',
          actorEmail: r.actor?.email ?? '',
          actorRole: r.actor?.role.name ?? 'System',
          action: r.action,
          entityType: r.entityType,
          entityLabel: r.entityLabel,
          details: r.details ?? '',
          ipAddress: r.ipAddress ?? '',
        })),
        null,
        2
      ),
    };
  }

  const headers = [
    'Timestamp',
    'Actor',
    'Role',
    'Action',
    'Entity Type',
    'Entity Label',
    'Details',
    'IP Address',
  ];
  const csvRows = rows.map((r) => [
    r.createdAt.toISOString(),
    r.actor?.fullName ?? 'System',
    r.actor?.role.name ?? 'System',
    r.action,
    r.entityType,
    r.entityLabel,
    r.details ?? '',
    r.ipAddress ?? '',
  ]);
  return {
    contentType: 'text/csv; charset=utf-8',
    filename: 'securedesk-audit-logs.csv',
    body: buildCsvDocument(headers, csvRows),
  };
}
