import type { AssetStatus, AssetType, Prisma, TicketPriority, TicketStatus, WarrantyStatus } from '@prisma/client';
import { buildPaginationMeta, normalizePagination } from '../utils/pagination.ts';
import { requireDatabase } from './databaseService.ts';

export interface TicketFilterInput {
  search?: string;
  status?: TicketStatus;
  priority?: TicketPriority;
  page?: number;
  limit?: number;
}

export interface AssetFilterInput {
  search?: string;
  deviceType?: AssetType;
  status?: AssetStatus;
  warrantyStatus?: WarrantyStatus;
  page?: number;
  limit?: number;
}

export interface EmployeeFilterInput {
  search?: string;
  department?: string;
  page?: number;
  limit?: number;
}

export interface ActivityFilterInput {
  page?: number;
  limit?: number;
}

export async function getDashboardSummary() {
  const prisma = requireDatabase();

  const [
    totalTickets,
    openTickets,
    inProgressTickets,
    resolvedTickets,
    totalAssets,
    activeEmployees,
    availableTechnicians,
    priorityGroups,
    recentTickets,
  ] = await Promise.all([
    prisma.ticket.count(),
    prisma.ticket.count({
      where: { status: { in: ['OPEN', 'ASSIGNED', 'IN_PROGRESS', 'PENDING', 'WAITING'] } },
    }),
    prisma.ticket.count({
      where: { status: 'IN_PROGRESS' },
    }),
    prisma.ticket.count({
      where: { status: { in: ['RESOLVED', 'CLOSED'] } },
    }),
    prisma.asset.count(),
    prisma.user.count({
      where: { isActive: true, accountStatus: 'ACTIVE' },
    }),
    prisma.user.count({
      where: { isTechnician: true, isActive: true, isAvailable: true },
    }),
    prisma.ticket.groupBy({
      by: ['priority'],
      _count: { priority: true },
    }),
    prisma.ticket.findMany({
      take: 6,
      orderBy: { createdAt: 'desc' },
      include: {
        requester: { select: { id: true, fullName: true, email: true } },
        assignee: { select: { id: true, fullName: true, email: true } },
      },
    }),
  ]);

  return {
    metrics: {
      totalTickets,
      openTickets,
      inProgressTickets,
      resolvedTickets,
      totalAssets,
      activeEmployees,
      availableTechnicians,
    },
    priorityDistribution: priorityGroups.map((group) => ({
      priority: group.priority,
      count: group._count.priority,
    })),
    recentTickets,
  };
}

export async function listTickets(filters: TicketFilterInput) {
  const prisma = requireDatabase();
  const { page, limit, skip, take } = normalizePagination(filters);
  const where: Prisma.TicketWhereInput = {};

  if (filters.status) where.status = filters.status;
  if (filters.priority) where.priority = filters.priority;
  if (filters.search) {
    where.OR = [
      { ticketNumber: { contains: filters.search, mode: 'insensitive' } },
      { subject: { contains: filters.search, mode: 'insensitive' } },
      { category: { contains: filters.search, mode: 'insensitive' } },
    ];
  }

  const [items, total] = await Promise.all([
    prisma.ticket.findMany({
      where,
      skip,
      take,
      orderBy: { createdAt: 'desc' },
      include: {
        requester: {
          select: {
            id: true,
            employeeCode: true,
            fullName: true,
            email: true,
            department: { select: { name: true } },
          },
        },
        assignee: {
          select: { id: true, employeeCode: true, fullName: true, email: true },
        },
        asset: {
          select: { id: true, assetTag: true, deviceName: true },
        },
      },
    }),
    prisma.ticket.count({ where }),
  ]);

  return { items, pagination: buildPaginationMeta(page, limit, total) };
}

export async function listAssets(filters: AssetFilterInput) {
  const prisma = requireDatabase();
  const { page, limit, skip, take } = normalizePagination(filters);
  const where: Prisma.AssetWhereInput = {};

  if (filters.deviceType) where.deviceType = filters.deviceType;
  if (filters.status) where.status = filters.status;
  if (filters.warrantyStatus) where.warrantyStatus = filters.warrantyStatus;
  if (filters.search) {
    where.OR = [
      { assetTag: { contains: filters.search, mode: 'insensitive' } },
      { deviceName: { contains: filters.search, mode: 'insensitive' } },
      { serialNumber: { contains: filters.search, mode: 'insensitive' } },
    ];
  }

  const [items, total] = await Promise.all([
    prisma.asset.findMany({
      where,
      skip,
      take,
      orderBy: { createdAt: 'desc' },
      include: {
        assignedTo: {
          select: {
            id: true,
            employeeCode: true,
            fullName: true,
            email: true,
            department: { select: { name: true } },
          },
        },
      },
    }),
    prisma.asset.count({ where }),
  ]);

  return { items, pagination: buildPaginationMeta(page, limit, total) };
}

export async function listEmployees(filters: EmployeeFilterInput) {
  const prisma = requireDatabase();
  const { page, limit, skip, take } = normalizePagination(filters);
  const where: Prisma.UserWhereInput = { isActive: true };

  if (filters.department) {
    where.department = { name: { equals: filters.department, mode: 'insensitive' } };
  }
  if (filters.search) {
    where.OR = [
      { employeeCode: { contains: filters.search, mode: 'insensitive' } },
      { fullName: { contains: filters.search, mode: 'insensitive' } },
      { email: { contains: filters.search, mode: 'insensitive' } },
    ];
  }

  const [items, total] = await Promise.all([
    prisma.user.findMany({
      where,
      skip,
      take,
      orderBy: { fullName: 'asc' },
      select: {
        id: true,
        employeeCode: true,
        fullName: true,
        email: true,
        jobTitle: true,
        location: true,
        accountStatus: true,
        isTechnician: true,
        department: { select: { id: true, name: true, code: true } },
        role: { select: { id: true, name: true, code: true } },
        assignedAssets: {
          select: { id: true, assetTag: true, deviceName: true, deviceType: true, status: true },
        },
      },
    }),
    prisma.user.count({ where }),
  ]);

  return { items, pagination: buildPaginationMeta(page, limit, total) };
}

export async function listTechnicians() {
  const prisma = requireDatabase();

  const technicians = await prisma.user.findMany({
    where: { isTechnician: true, isActive: true },
    orderBy: { fullName: 'asc' },
    select: {
      id: true,
      employeeCode: true,
      fullName: true,
      email: true,
      jobTitle: true,
      isAvailable: true,
      maxActiveTickets: true,
      department: { select: { name: true } },
      technicianSkills: { select: { skillName: true, proficiency: true } },
      assignedTickets: { select: { id: true, status: true } },
    },
  });

  return technicians.map((tech) => {
    const activeTickets = tech.assignedTickets.filter((t) =>
      ['OPEN', 'ASSIGNED', 'IN_PROGRESS', 'PENDING', 'WAITING'].includes(t.status)
    ).length;
    const resolvedTickets = tech.assignedTickets.filter((t) =>
      ['RESOLVED', 'CLOSED'].includes(t.status)
    ).length;

    return {
      id: tech.id,
      employeeCode: tech.employeeCode,
      fullName: tech.fullName,
      email: tech.email,
      jobTitle: tech.jobTitle,
      isAvailable: tech.isAvailable,
      department: tech.department?.name ?? 'IT Operations',
      skills: tech.technicianSkills.map((s) => s.skillName),
      activeTickets,
      resolvedTickets,
      maxActiveTickets: tech.maxActiveTickets,
      workloadPercent: Math.min(
        100,
        Math.round((activeTickets / Math.max(1, tech.maxActiveTickets)) * 100)
      ),
    };
  });
}

export async function listActivityLogs(filters: ActivityFilterInput) {
  const prisma = requireDatabase();
  const { page, limit, skip, take } = normalizePagination(filters);

  const [items, total] = await Promise.all([
    prisma.activityLog.findMany({
      skip,
      take,
      orderBy: { createdAt: 'desc' },
      include: {
        actor: {
          select: { id: true, fullName: true, email: true, role: { select: { name: true } } },
        },
      },
    }),
    prisma.activityLog.count(),
  ]);

  return { items, pagination: buildPaginationMeta(page, limit, total) };
}
