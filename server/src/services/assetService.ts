import type {
  AssetCondition,
  AssetStatus,
  AssetType,
  Prisma,
  WarrantyStatus,
} from '@prisma/client';
import { AppError } from '../utils/apiResponse.ts';
import { buildPaginationMeta, normalizePagination } from '../utils/pagination.ts';
import { requireDatabase } from './databaseService.ts';

const PUBLIC_USER_SELECT = {
  id: true,
  employeeCode: true,
  fullName: true,
  email: true,
  department: { select: { id: true, name: true, code: true } },
} satisfies Prisma.UserSelect;

const WARRANTY_EXPIRING_SOON_DAYS = 90;

export function computeWarrantyStatus(
  warrantyExpiresAt: Date | null | undefined,
  now: Date = new Date()
): WarrantyStatus {
  if (!warrantyExpiresAt) return 'EXPIRED';
  if (warrantyExpiresAt.getTime() < now.getTime()) return 'EXPIRED';
  const diffDays = (warrantyExpiresAt.getTime() - now.getTime()) / (1000 * 60 * 60 * 24);
  if (diffDays <= WARRANTY_EXPIRING_SOON_DAYS) return 'EXPIRING_SOON';
  return 'ACTIVE';
}

export interface AssetActor {
  id: string;
  organizationId: string;
  roleCode: string;
}

export interface ListAssetsQuery {
  search?: string;
  deviceType?: AssetType;
  status?: AssetStatus;
  warrantyStatus?: WarrantyStatus;
  condition?: AssetCondition;
  assignedToId?: string;
  sortBy?: 'assetTag' | 'deviceName' | 'purchaseDate' | 'warrantyExpiresAt' | 'createdAt';
  sortDir?: 'asc' | 'desc';
  page?: number;
  limit?: number;
}

export interface CreateAssetInput {
  assetTag: string;
  serialNumber: string;
  deviceName: string;
  deviceType: AssetType;
  status?: AssetStatus;
  manufacturer?: string | null;
  model?: string | null;
  purchaseDate: string;
  warrantyExpiresAt?: string | null;
  condition?: AssetCondition;
  notes?: string | null;
  assignedToId?: string | null;
}

export interface UpdateAssetInput {
  deviceName?: string;
  deviceType?: AssetType;
  status?: AssetStatus;
  manufacturer?: string | null;
  model?: string | null;
  purchaseDate?: string;
  warrantyExpiresAt?: string | null;
  condition?: AssetCondition;
  notes?: string | null;
}

function isStaffRole(roleCode: string): boolean {
  const upper = roleCode.toUpperCase();
  return upper === 'ADMIN' || upper === 'TECHNICIAN';
}

export async function listAssets(actor: AssetActor, query: ListAssetsQuery) {
  const prisma = requireDatabase();
  const { page, limit, skip, take } = normalizePagination(query);

  const where: Prisma.AssetWhereInput = {
    organizationId: actor.organizationId,
  };

  if (!isStaffRole(actor.roleCode)) {
    where.assignedToId = actor.id;
  } else if (query.assignedToId) {
    where.assignedToId = query.assignedToId === 'UNASSIGNED' ? null : query.assignedToId;
  }

  if (query.deviceType) where.deviceType = query.deviceType;
  if (query.status) where.status = query.status;
  if (query.warrantyStatus) where.warrantyStatus = query.warrantyStatus;
  if (query.condition) where.condition = query.condition;

  if (query.search) {
    where.OR = [
      { assetTag: { contains: query.search, mode: 'insensitive' } },
      { serialNumber: { contains: query.search, mode: 'insensitive' } },
      { deviceName: { contains: query.search, mode: 'insensitive' } },
      { manufacturer: { contains: query.search, mode: 'insensitive' } },
      { model: { contains: query.search, mode: 'insensitive' } },
      { assignedTo: { fullName: { contains: query.search, mode: 'insensitive' } } },
    ];
  }

  const sortBy = query.sortBy ?? 'assetTag';
  const sortDir = query.sortDir ?? 'asc';
  const orderBy: Prisma.AssetOrderByWithRelationInput = { [sortBy]: sortDir };

  const [items, total] = await Promise.all([
    prisma.asset.findMany({
      where,
      skip,
      take,
      orderBy,
      include: {
        assignedTo: { select: PUBLIC_USER_SELECT },
        _count: { select: { tickets: true, assignments: true } },
      },
    }),
    prisma.asset.count({ where }),
  ]);

  return {
    items,
    pagination: buildPaginationMeta(page, limit, total),
  };
}

export async function getAssetMetaOptions(actor: AssetActor) {
  const prisma = requireDatabase();
  const employees = await prisma.user.findMany({
    where: {
      organizationId: actor.organizationId,
      isActive: true,
      accountStatus: 'ACTIVE',
    },
    orderBy: { fullName: 'asc' },
    select: PUBLIC_USER_SELECT,
  });
  return { employees };
}

export async function getAssetById(actor: AssetActor, assetId: string) {
  const prisma = requireDatabase();
  const asset = await prisma.asset.findFirst({
    where: { id: assetId, organizationId: actor.organizationId },
    include: {
      assignedTo: { select: PUBLIC_USER_SELECT },
      assignments: {
        orderBy: { assignedAt: 'desc' },
        include: {
          user: { select: PUBLIC_USER_SELECT },
          assignedBy: { select: { id: true, fullName: true, employeeCode: true } },
        },
      },
      tickets: {
        orderBy: { createdAt: 'desc' },
        take: 25,
        select: {
          id: true,
          ticketNumber: true,
          subject: true,
          priority: true,
          status: true,
          createdAt: true,
        },
      },
    },
  });

  if (!asset) {
    throw new AppError(404, 'ASSET_NOT_FOUND', 'Asset was not found in this organization.');
  }

  if (!isStaffRole(actor.roleCode) && asset.assignedToId !== actor.id) {
    throw new AppError(403, 'FORBIDDEN', 'You do not have permission to view this asset.');
  }

  return asset;
}

export async function createAsset(
  actor: AssetActor,
  input: CreateAssetInput,
  ipAddress?: string
) {
  const prisma = requireDatabase();
  const assetTag = input.assetTag.toUpperCase();
  const serialNumber = input.serialNumber.trim();

  const duplicate = await prisma.asset.findFirst({
    where: {
      organizationId: actor.organizationId,
      OR: [{ assetTag }, { serialNumber }],
    },
    select: { assetTag: true, serialNumber: true },
  });

  if (duplicate) {
    const conflictField = duplicate.assetTag === assetTag ? 'asset tag' : 'serial number';
    throw new AppError(409, 'ASSET_CONFLICT', `An asset with this ${conflictField} already exists.`);
  }

  let assigneeId: string | null = null;
  if (input.assignedToId) {
    const user = await prisma.user.findFirst({
      where: {
        id: input.assignedToId,
        organizationId: actor.organizationId,
        isActive: true,
        accountStatus: 'ACTIVE',
      },
      select: { id: true },
    });
    if (!user) {
      throw new AppError(404, 'EMPLOYEE_NOT_FOUND', 'Assigned employee was not found or inactive.');
    }
    assigneeId = user.id;
  }

  const purchaseDate = new Date(input.purchaseDate);
  const warrantyExpiresAt = input.warrantyExpiresAt ? new Date(input.warrantyExpiresAt) : null;
  const warrantyStatus = computeWarrantyStatus(warrantyExpiresAt);
  const status: AssetStatus = assigneeId ? 'ASSIGNED' : (input.status ?? 'AVAILABLE');

  return prisma.$transaction(async (tx) => {
    const asset = await tx.asset.create({
      data: {
        organizationId: actor.organizationId,
        assetTag,
        serialNumber,
        deviceName: input.deviceName,
        deviceType: input.deviceType,
        status,
        manufacturer: input.manufacturer ?? null,
        model: input.model ?? null,
        assignedToId: assigneeId,
        purchaseDate,
        warrantyExpiresAt,
        warrantyStatus,
        condition: input.condition ?? 'GOOD',
        notes: input.notes ?? null,
      },
      include: {
        assignedTo: { select: PUBLIC_USER_SELECT },
        _count: { select: { tickets: true, assignments: true } },
      },
    });

    if (assigneeId) {
      await tx.assetAssignment.create({
        data: {
          organizationId: actor.organizationId,
          assetId: asset.id,
          userId: assigneeId,
          assignedById: actor.id,
          notes: 'Initial assignment on asset registration',
        },
      });
    }

    await tx.activityLog.create({
      data: {
        organizationId: actor.organizationId,
        actorId: actor.id,
        action: 'ASSET_REGISTERED',
        entityType: 'Asset',
        entityId: asset.id,
        entityLabel: asset.assetTag,
        details: `Registered ${asset.deviceName} (${asset.assetTag})`,
        ipAddress: ipAddress ?? null,
      },
    });

    if (assigneeId && assigneeId !== actor.id) {
      await tx.notification.create({
        data: {
          organizationId: actor.organizationId,
          userId: assigneeId,
          type: 'ASSET_ASSIGNED',
          title: `Asset assigned: ${asset.assetTag}`,
          message: asset.deviceName,
          relatedEntityType: 'Asset',
          relatedEntityId: asset.id,
        },
      });
    }

    return asset;
  });
}

export async function updateAsset(
  actor: AssetActor,
  assetId: string,
  input: UpdateAssetInput,
  ipAddress?: string
) {
  const prisma = requireDatabase();

  const existing = await prisma.asset.findFirst({
    where: { id: assetId, organizationId: actor.organizationId },
  });
  if (!existing) {
    throw new AppError(404, 'ASSET_NOT_FOUND', 'Asset was not found.');
  }

  const data: Prisma.AssetUpdateInput = {};
  if (input.deviceName !== undefined) data.deviceName = input.deviceName;
  if (input.deviceType !== undefined) data.deviceType = input.deviceType;
  if (input.status !== undefined) data.status = input.status;
  if (input.manufacturer !== undefined) data.manufacturer = input.manufacturer;
  if (input.model !== undefined) data.model = input.model;
  if (input.condition !== undefined) data.condition = input.condition;
  if (input.notes !== undefined) data.notes = input.notes;
  if (input.purchaseDate !== undefined) data.purchaseDate = new Date(input.purchaseDate);
  if (input.warrantyExpiresAt !== undefined) {
    const expiry = input.warrantyExpiresAt ? new Date(input.warrantyExpiresAt) : null;
    data.warrantyExpiresAt = expiry;
    data.warrantyStatus = computeWarrantyStatus(expiry);
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.asset.update({
      where: { id: existing.id },
      data,
      include: {
        assignedTo: { select: PUBLIC_USER_SELECT },
        _count: { select: { tickets: true, assignments: true } },
      },
    });

    await tx.activityLog.create({
      data: {
        organizationId: actor.organizationId,
        actorId: actor.id,
        action: 'ASSET_UPDATED',
        entityType: 'Asset',
        entityId: existing.id,
        entityLabel: existing.assetTag,
        details: `Updated hardware record for ${updated.deviceName} (${existing.assetTag})`,
        ipAddress: ipAddress ?? null,
      },
    });

    return updated;
  });
}

export async function assignAsset(
  actor: AssetActor,
  assetId: string,
  userId: string,
  notes?: string,
  ipAddress?: string
) {
  const prisma = requireDatabase();

  const existing = await prisma.asset.findFirst({
    where: { id: assetId, organizationId: actor.organizationId },
  });
  if (!existing) {
    throw new AppError(404, 'ASSET_NOT_FOUND', 'Asset was not found.');
  }
  if (existing.status === 'RETIRED') {
    throw new AppError(400, 'ASSET_RETIRED', 'Retired assets cannot be assigned to employees.');
  }

  const employee = await prisma.user.findFirst({
    where: {
      id: userId,
      organizationId: actor.organizationId,
      isActive: true,
      accountStatus: 'ACTIVE',
    },
    select: { id: true, fullName: true },
  });
  if (!employee) {
    throw new AppError(404, 'EMPLOYEE_NOT_FOUND', 'Selected employee was not found or inactive.');
  }

  const now = new Date();
  return prisma.$transaction(async (tx) => {
    // Close any open assignment history row first
    await tx.assetAssignment.updateMany({
      where: { assetId: existing.id, returnedAt: null },
      data: { returnedAt: now },
    });

    await tx.assetAssignment.create({
      data: {
        organizationId: actor.organizationId,
        assetId: existing.id,
        userId: employee.id,
        assignedById: actor.id,
        notes: notes ?? null,
      },
    });

    const updated = await tx.asset.update({
      where: { id: existing.id },
      data: {
        assignedToId: employee.id,
        status: 'ASSIGNED',
      },
      include: {
        assignedTo: { select: PUBLIC_USER_SELECT },
        _count: { select: { tickets: true, assignments: true } },
      },
    });

    await tx.activityLog.create({
      data: {
        organizationId: actor.organizationId,
        actorId: actor.id,
        action: 'ASSET_ASSIGNED',
        entityType: 'Asset',
        entityId: existing.id,
        entityLabel: existing.assetTag,
        details: `Assigned ${existing.deviceName} (${existing.assetTag}) to ${employee.fullName}`,
        ipAddress: ipAddress ?? null,
      },
    });

    if (employee.id !== actor.id) {
      await tx.notification.create({
        data: {
          organizationId: actor.organizationId,
          userId: employee.id,
          type: 'ASSET_ASSIGNED',
          title: `Asset assigned: ${existing.assetTag}`,
          message: existing.deviceName,
          relatedEntityType: 'Asset',
          relatedEntityId: existing.id,
        },
      });
    }

    return updated;
  });
}

export async function returnAsset(
  actor: AssetActor,
  assetId: string,
  input: { condition?: AssetCondition; nextStatus?: 'AVAILABLE' | 'UNDER_MAINTENANCE'; notes?: string },
  ipAddress?: string
) {
  const prisma = requireDatabase();

  const existing = await prisma.asset.findFirst({
    where: { id: assetId, organizationId: actor.organizationId },
    include: { assignedTo: { select: { id: true, fullName: true } } },
  });
  if (!existing) {
    throw new AppError(404, 'ASSET_NOT_FOUND', 'Asset was not found.');
  }

  const now = new Date();
  const nextStatus: AssetStatus = input.nextStatus ?? 'AVAILABLE';

  return prisma.$transaction(async (tx) => {
    await tx.assetAssignment.updateMany({
      where: { assetId: existing.id, returnedAt: null },
      data: {
        returnedAt: now,
        notes: input.notes ?? undefined,
      },
    });

    const updated = await tx.asset.update({
      where: { id: existing.id },
      data: {
        assignedToId: null,
        status: nextStatus,
        ...(input.condition ? { condition: input.condition } : {}),
      },
      include: {
        assignedTo: { select: PUBLIC_USER_SELECT },
        _count: { select: { tickets: true, assignments: true } },
      },
    });

    await tx.activityLog.create({
      data: {
        organizationId: actor.organizationId,
        actorId: actor.id,
        action: 'ASSET_RETURNED',
        entityType: 'Asset',
        entityId: existing.id,
        entityLabel: existing.assetTag,
        details: existing.assignedTo
          ? `Returned ${existing.assetTag} from ${existing.assignedTo.fullName} (${nextStatus})`
          : `Moved ${existing.assetTag} to ${nextStatus}`,
        ipAddress: ipAddress ?? null,
      },
    });

    return updated;
  });
}

export async function retireAsset(
  actor: AssetActor,
  assetId: string,
  notes?: string,
  ipAddress?: string
) {
  const prisma = requireDatabase();

  const existing = await prisma.asset.findFirst({
    where: { id: assetId, organizationId: actor.organizationId },
  });
  if (!existing) {
    throw new AppError(404, 'ASSET_NOT_FOUND', 'Asset was not found.');
  }

  const now = new Date();
  return prisma.$transaction(async (tx) => {
    await tx.assetAssignment.updateMany({
      where: { assetId: existing.id, returnedAt: null },
      data: { returnedAt: now },
    });

    const updated = await tx.asset.update({
      where: { id: existing.id },
      data: {
        assignedToId: null,
        status: 'RETIRED',
        condition: 'RETIRED',
        ...(notes ? { notes } : {}),
      },
      include: {
        assignedTo: { select: PUBLIC_USER_SELECT },
        _count: { select: { tickets: true, assignments: true } },
      },
    });

    await tx.activityLog.create({
      data: {
        organizationId: actor.organizationId,
        actorId: actor.id,
        action: 'ASSET_UPDATED',
        entityType: 'Asset',
        entityId: existing.id,
        entityLabel: existing.assetTag,
        details: `Retired hardware asset ${existing.assetTag} (${existing.deviceName})`,
        ipAddress: ipAddress ?? null,
      },
    });

    return updated;
  });
}
