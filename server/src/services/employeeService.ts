import type { AccountStatus, Prisma } from '@prisma/client';
import { AppError } from '../utils/apiResponse.ts';
import { buildPaginationMeta, normalizePagination } from '../utils/pagination.ts';
import { requireDatabase } from './databaseService.ts';

export interface EmployeeListFilter {
  search?: string;
  department?: string;
  accountStatus?: AccountStatus;
  includeInactive?: boolean;
  page?: number;
  limit?: number;
}

export interface CreateEmployeeInput {
  employeeCode: string;
  fullName: string;
  email: string;
  departmentId?: string | null;
  roleCode: 'EMPLOYEE' | 'TECHNICIAN' | 'ADMIN';
  jobTitle?: string | null;
  location?: string | null;
}

export interface UpdateEmployeeInput {
  fullName?: string;
  departmentId?: string | null;
  roleCode?: 'EMPLOYEE' | 'TECHNICIAN' | 'ADMIN';
  jobTitle?: string | null;
  location?: string | null;
  accountStatus?: AccountStatus;
}

export interface DepartmentInput {
  name: string;
  code: string;
  costCenter?: string | null;
}

const PUBLIC_EMPLOYEE_SELECT = {
  id: true,
  employeeCode: true,
  fullName: true,
  email: true,
  jobTitle: true,
  location: true,
  accountStatus: true,
  isTechnician: true,
  isActive: true,
  lastLoginAt: true,
  createdAt: true,
  department: { select: { id: true, name: true, code: true } },
  role: { select: { id: true, name: true, code: true } },
  assignedAssets: {
    select: {
      id: true,
      assetTag: true,
      deviceName: true,
      deviceType: true,
      status: true,
      condition: true,
    },
  },
} satisfies Prisma.UserSelect;

export async function listOrganizationEmployees(
  organizationId: string,
  filters: EmployeeListFilter
) {
  const prisma = requireDatabase();
  const { page, limit, skip, take } = normalizePagination(filters);
  const where: Prisma.UserWhereInput = { organizationId };

  if (!filters.includeInactive) {
    where.isActive = true;
  }
  if (filters.accountStatus) {
    where.accountStatus = filters.accountStatus;
  }
  if (filters.department) {
    where.department = {
      OR: [
        { name: { equals: filters.department, mode: 'insensitive' } },
        { code: { equals: filters.department, mode: 'insensitive' } },
      ],
    };
  }
  if (filters.search) {
    where.OR = [
      { employeeCode: { contains: filters.search, mode: 'insensitive' } },
      { fullName: { contains: filters.search, mode: 'insensitive' } },
      { email: { contains: filters.search, mode: 'insensitive' } },
      { jobTitle: { contains: filters.search, mode: 'insensitive' } },
    ];
  }

  const [items, total] = await Promise.all([
    prisma.user.findMany({
      where,
      skip,
      take,
      orderBy: { fullName: 'asc' },
      select: PUBLIC_EMPLOYEE_SELECT,
    }),
    prisma.user.count({ where }),
  ]);

  return { items, pagination: buildPaginationMeta(page, limit, total) };
}

export async function getEmployeeProfile(organizationId: string, employeeId: string) {
  const prisma = requireDatabase();

  const employee = await prisma.user.findFirst({
    where: { id: employeeId, organizationId },
    select: {
      ...PUBLIC_EMPLOYEE_SELECT,
      requestedTickets: {
        take: 15,
        orderBy: { createdAt: 'desc' },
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

  if (!employee) {
    throw new AppError(404, 'EMPLOYEE_NOT_FOUND', 'Employee record was not found.');
  }

  return employee;
}

export async function createEmployee(
  organizationId: string,
  actorId: string,
  input: CreateEmployeeInput,
  ipAddress?: string
) {
  const prisma = requireDatabase();
  const normalizedEmail = input.email.trim().toLowerCase();
  const normalizedCode = input.employeeCode.trim().toUpperCase();

  const existing = await prisma.user.findFirst({
    where: {
      organizationId,
      OR: [{ email: normalizedEmail }, { employeeCode: normalizedCode }],
    },
    select: { email: true, employeeCode: true },
  });

  if (existing) {
    throw new AppError(
      409,
      'EMPLOYEE_ALREADY_EXISTS',
      existing.email === normalizedEmail
        ? 'An employee with this email already exists.'
        : 'An employee with this employee code already exists.'
    );
  }

  if (input.departmentId) {
    const dept = await prisma.department.findFirst({
      where: { id: input.departmentId, organizationId },
      select: { id: true },
    });
    if (!dept) {
      throw new AppError(400, 'DEPARTMENT_NOT_FOUND', 'Selected department does not exist.');
    }
  }

  const role = await prisma.role.upsert({
    where: { organizationId_code: { organizationId, code: input.roleCode } },
    update: {},
    create: {
      organizationId,
      code: input.roleCode,
      name:
        input.roleCode === 'ADMIN'
          ? 'Administrator'
          : input.roleCode === 'TECHNICIAN'
            ? 'IT Technician'
            : 'Employee',
      permissions:
        input.roleCode === 'ADMIN'
          ? ['*']
          : input.roleCode === 'TECHNICIAN'
            ? ['tickets:read', 'tickets:update', 'tickets:comment', 'assets:read']
            : ['tickets:create', 'tickets:read:own', 'assets:read:own'],
    },
  });

  const employee = await prisma.user.create({
    data: {
      organizationId,
      roleId: role.id,
      departmentId: input.departmentId ?? null,
      employeeCode: normalizedCode,
      fullName: input.fullName.trim(),
      email: normalizedEmail,
      jobTitle: input.jobTitle?.trim() || null,
      location: input.location?.trim() || null,
      accountStatus: 'INVITED',
      isActive: true,
      isTechnician: input.roleCode === 'TECHNICIAN',
    },
    select: PUBLIC_EMPLOYEE_SELECT,
  });

  await prisma.activityLog.create({
    data: {
      organizationId,
      actorId,
      action: 'USER_CREATED',
      entityType: 'Employee',
      entityId: employee.id,
      entityLabel: employee.employeeCode,
      details: `Created employee profile for ${employee.fullName} (${employee.email}) with role ${input.roleCode}.`,
      ipAddress: ipAddress ?? null,
    },
  });

  return employee;
}

export async function updateEmployee(
  organizationId: string,
  actorId: string,
  employeeId: string,
  input: UpdateEmployeeInput,
  ipAddress?: string
) {
  const prisma = requireDatabase();

  const existing = await prisma.user.findFirst({
    where: { id: employeeId, organizationId },
    select: { id: true, employeeCode: true, fullName: true },
  });

  if (!existing) {
    throw new AppError(404, 'EMPLOYEE_NOT_FOUND', 'Employee record was not found.');
  }

  const data: Prisma.UserUncheckedUpdateInput = {};
  if (input.fullName !== undefined) data.fullName = input.fullName.trim();
  if (input.jobTitle !== undefined) data.jobTitle = input.jobTitle?.trim() || null;
  if (input.location !== undefined) data.location = input.location?.trim() || null;

  if (input.departmentId !== undefined) {
    if (input.departmentId) {
      const dept = await prisma.department.findFirst({
        where: { id: input.departmentId, organizationId },
        select: { id: true },
      });
      if (!dept) {
        throw new AppError(400, 'DEPARTMENT_NOT_FOUND', 'Selected department does not exist.');
      }
      data.departmentId = dept.id;
    } else {
      data.departmentId = null;
    }
  }

  if (input.roleCode !== undefined) {
    const role = await prisma.role.upsert({
      where: { organizationId_code: { organizationId, code: input.roleCode } },
      update: {},
      create: {
        organizationId,
        code: input.roleCode,
        name: input.roleCode === 'ADMIN' ? 'Administrator' : input.roleCode === 'TECHNICIAN' ? 'IT Technician' : 'Employee',
      },
    });
    data.roleId = role.id;
    data.isTechnician = input.roleCode === 'TECHNICIAN';
  }

  if (input.accountStatus !== undefined) {
    data.accountStatus = input.accountStatus;
    data.isActive = input.accountStatus !== 'DEACTIVATED';
  }

  const updated = await prisma.user.update({
    where: { id: employeeId },
    data,
    select: PUBLIC_EMPLOYEE_SELECT,
  });

  await prisma.activityLog.create({
    data: {
      organizationId,
      actorId,
      action: 'USER_UPDATED',
      entityType: 'Employee',
      entityId: updated.id,
      entityLabel: updated.employeeCode,
      details: `Updated employee profile for ${updated.fullName}.`,
      ipAddress: ipAddress ?? null,
    },
  });

  return updated;
}

export async function deactivateEmployee(
  organizationId: string,
  actorId: string,
  employeeId: string,
  ipAddress?: string
) {
  if (actorId === employeeId) {
    throw new AppError(400, 'CANNOT_DEACTIVATE_SELF', 'You cannot deactivate your own active account.');
  }

  const prisma = requireDatabase();
  const existing = await prisma.user.findFirst({
    where: { id: employeeId, organizationId },
    select: {
      id: true,
      fullName: true,
      employeeCode: true,
      _count: {
        select: {
          assignedAssets: true,
          assignedTickets: { where: { status: { in: ['OPEN', 'ASSIGNED', 'IN_PROGRESS', 'PENDING', 'WAITING'] } } },
        },
      },
    },
  });

  if (!existing) {
    throw new AppError(404, 'EMPLOYEE_NOT_FOUND', 'Employee record was not found.');
  }

  const updated = await prisma.user.update({
    where: { id: employeeId },
    data: { isActive: false, isAvailable: false, accountStatus: 'DEACTIVATED' },
    select: PUBLIC_EMPLOYEE_SELECT,
  });

  await prisma.activityLog.create({
    data: {
      organizationId,
      actorId,
      action: 'USER_UPDATED',
      entityType: 'Employee',
      entityId: updated.id,
      entityLabel: updated.employeeCode,
      details: `Deactivated employee ${existing.fullName}. Assigned assets remaining: ${existing._count.assignedAssets}.`,
      ipAddress: ipAddress ?? null,
    },
  });

  return {
    employee: updated,
    warnings:
      existing._count.assignedAssets > 0 || existing._count.assignedTickets > 0
        ? {
            assignedAssets: existing._count.assignedAssets,
            openAssignedTickets: existing._count.assignedTickets,
          }
        : null,
  };
}

export async function listDepartments(organizationId: string) {
  const prisma = requireDatabase();
  const departments = await prisma.department.findMany({
    where: { organizationId },
    orderBy: { name: 'asc' },
    include: {
      _count: {
        select: { users: { where: { isActive: true } } },
      },
    },
  });

  return departments.map((dept) => ({
    id: dept.id,
    name: dept.name,
    code: dept.code,
    costCenter: dept.costCenter,
    memberCount: dept._count.users,
    createdAt: dept.createdAt,
    updatedAt: dept.updatedAt,
  }));
}

export async function createDepartment(
  organizationId: string,
  actorId: string,
  input: DepartmentInput,
  ipAddress?: string
) {
  const prisma = requireDatabase();
  const code = input.code.trim().toUpperCase();

  const existing = await prisma.department.findUnique({
    where: { organizationId_code: { organizationId, code } },
    select: { id: true },
  });

  if (existing) {
    throw new AppError(409, 'DEPARTMENT_EXISTS', `Department code "${code}" already exists.`);
  }

  const department = await prisma.department.create({
    data: {
      organizationId,
      name: input.name.trim(),
      code,
      costCenter: input.costCenter?.trim() || null,
    },
  });

  await prisma.activityLog.create({
    data: {
      organizationId,
      actorId,
      action: 'SETTINGS_UPDATED',
      entityType: 'Department',
      entityId: department.id,
      entityLabel: department.code,
      details: `Created department "${department.name}" (${department.code}).`,
      ipAddress: ipAddress ?? null,
    },
  });

  return { ...department, memberCount: 0 };
}

export async function updateDepartment(
  organizationId: string,
  actorId: string,
  departmentId: string,
  input: Partial<DepartmentInput>,
  ipAddress?: string
) {
  const prisma = requireDatabase();
  const existing = await prisma.department.findFirst({
    where: { id: departmentId, organizationId },
    select: { id: true },
  });

  if (!existing) {
    throw new AppError(404, 'DEPARTMENT_NOT_FOUND', 'Department was not found.');
  }

  const updated = await prisma.department.update({
    where: { id: departmentId },
    data: {
      ...(input.name !== undefined ? { name: input.name.trim() } : {}),
      ...(input.code !== undefined ? { code: input.code.trim().toUpperCase() } : {}),
      ...(input.costCenter !== undefined ? { costCenter: input.costCenter?.trim() || null } : {}),
    },
    include: { _count: { select: { users: { where: { isActive: true } } } } },
  });

  await prisma.activityLog.create({
    data: {
      organizationId,
      actorId,
      action: 'SETTINGS_UPDATED',
      entityType: 'Department',
      entityId: updated.id,
      entityLabel: updated.code,
      details: `Updated department "${updated.name}".`,
      ipAddress: ipAddress ?? null,
    },
  });

  return {
    id: updated.id,
    name: updated.name,
    code: updated.code,
    costCenter: updated.costCenter,
    memberCount: updated._count.users,
    createdAt: updated.createdAt,
    updatedAt: updated.updatedAt,
  };
}

export async function deleteDepartment(
  organizationId: string,
  actorId: string,
  departmentId: string,
  ipAddress?: string
) {
  const prisma = requireDatabase();
  const existing = await prisma.department.findFirst({
    where: { id: departmentId, organizationId },
    include: { _count: { select: { users: true } } },
  });

  if (!existing) {
    throw new AppError(404, 'DEPARTMENT_NOT_FOUND', 'Department was not found.');
  }

  if (existing._count.users > 0) {
    throw new AppError(
      409,
      'DEPARTMENT_NOT_EMPTY',
      `Cannot delete "${existing.name}" while ${existing._count.users} employee record(s) are assigned to it.`
    );
  }

  await prisma.department.delete({ where: { id: departmentId } });

  await prisma.activityLog.create({
    data: {
      organizationId,
      actorId,
      action: 'SETTINGS_UPDATED',
      entityType: 'Department',
      entityId: existing.id,
      entityLabel: existing.code,
      details: `Deleted empty department "${existing.name}".`,
      ipAddress: ipAddress ?? null,
    },
  });

  return { deletedId: departmentId };
}
