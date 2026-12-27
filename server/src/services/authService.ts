import crypto from 'crypto';
import { AppError } from '../utils/apiResponse.ts';
import {
  generateResetToken,
  hashPassword,
  hashResetToken,
  revokeAccessToken,
  signAccessToken,
  verifyPassword,
  type AccessTokenPayload,
} from '../utils/security.ts';
import { requireDatabase } from './databaseService.ts';

export interface RegisterInput {
  fullName: string;
  email: string;
  password: string;
  organizationSlug?: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface PublicAuthUser {
  id: string;
  organizationId: string;
  organizationName: string;
  employeeCode: string;
  fullName: string;
  email: string;
  jobTitle: string | null;
  roleCode: string;
  roleName: string;
  departmentName: string | null;
  isTechnician: boolean;
  accountStatus: string;
  avatarUrl: string | null;
}

function mapPublicUser(user: {
  id: string;
  organizationId: string;
  employeeCode: string;
  fullName: string;
  email: string;
  jobTitle: string | null;
  isTechnician: boolean;
  accountStatus: string;
  avatarUrl: string | null;
  organization: { name: string };
  role: { code: string; name: string };
  department: { name: string } | null;
}): PublicAuthUser {
  return {
    id: user.id,
    organizationId: user.organizationId,
    organizationName: user.organization.name,
    employeeCode: user.employeeCode,
    fullName: user.fullName,
    email: user.email,
    jobTitle: user.jobTitle,
    roleCode: user.role.code.toUpperCase(),
    roleName: user.role.name,
    departmentName: user.department?.name ?? null,
    isTechnician: user.isTechnician,
    accountStatus: user.accountStatus,
    avatarUrl: user.avatarUrl,
  };
}

export async function registerUser(input: RegisterInput, ipAddress?: string) {
  const prisma = requireDatabase();
  const email = input.email.trim().toLowerCase();

  const org = input.organizationSlug
    ? await prisma.organization.findUnique({ where: { slug: input.organizationSlug } })
    : await prisma.organization.findFirst({ orderBy: { createdAt: 'asc' } });

  if (!org) {
    throw new AppError(
      400,
      'ORGANIZATION_NOT_FOUND',
      'No organization is initialized yet. Run the database seed script or contact your administrator.'
    );
  }

  const existing = await prisma.user.findUnique({
    where: { organizationId_email: { organizationId: org.id, email } },
    select: { id: true },
  });

  if (existing) {
    throw new AppError(409, 'EMAIL_ALREADY_REGISTERED', 'An account with this email already exists.');
  }

  const employeeRole = await prisma.role.upsert({
    where: { organizationId_code: { organizationId: org.id, code: 'EMPLOYEE' } },
    update: {},
    create: {
      organizationId: org.id,
      code: 'EMPLOYEE',
      name: 'Employee',
      description: 'Standard self-service employee role',
      permissions: ['tickets:create', 'tickets:read:own', 'tickets:comment:own', 'assets:read:own'],
    },
  });

  const employeeCode = `EMP-${crypto.randomInt(10000, 99999)}`;
  const user = await prisma.user.create({
    data: {
      organizationId: org.id,
      roleId: employeeRole.id,
      employeeCode,
      fullName: input.fullName.trim(),
      email,
      passwordHash: hashPassword(input.password),
      accountStatus: 'ACTIVE',
      isActive: true,
      isTechnician: false,
    },
    select: {
      id: true,
      organizationId: true,
      employeeCode: true,
      fullName: true,
      email: true,
      jobTitle: true,
      isTechnician: true,
      accountStatus: true,
      avatarUrl: true,
      organization: { select: { name: true } },
      role: { select: { code: true, name: true } },
      department: { select: { name: true } },
    },
  });

  await prisma.activityLog.create({
    data: {
      organizationId: org.id,
      actorId: user.id,
      action: 'USER_CREATED',
      entityType: 'User',
      entityId: user.id,
      entityLabel: user.email,
      details: 'Self-service account registered with EMPLOYEE role.',
      ipAddress: ipAddress ?? null,
    },
  });

  const signed = signAccessToken({
    userId: user.id,
    organizationId: user.organizationId,
    roleCode: user.role.code,
    email: user.email,
  });

  return {
    token: signed.token,
    expiresInSeconds: signed.expiresInSeconds,
    user: mapPublicUser(user),
  };
}

export async function loginUser(input: LoginInput, ipAddress?: string) {
  const prisma = requireDatabase();
  const email = input.email.trim().toLowerCase();

  const user = await prisma.user.findFirst({
    where: { email },
    select: {
      id: true,
      organizationId: true,
      employeeCode: true,
      fullName: true,
      email: true,
      passwordHash: true,
      jobTitle: true,
      isTechnician: true,
      isActive: true,
      accountStatus: true,
      avatarUrl: true,
      organization: { select: { name: true } },
      role: { select: { code: true, name: true } },
      department: { select: { name: true } },
    },
  });

  if (!user || !verifyPassword(input.password, user.passwordHash)) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email address or password.');
  }

  if (!user.isActive || user.accountStatus !== 'ACTIVE') {
    throw new AppError(
      403,
      'ACCOUNT_INACTIVE',
      `Your account status is ${user.accountStatus}. Contact your IT administrator.`
    );
  }

  await Promise.all([
    prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    }),
    prisma.activityLog.create({
      data: {
        organizationId: user.organizationId,
        actorId: user.id,
        action: 'USER_LOGIN',
        entityType: 'User',
        entityId: user.id,
        entityLabel: user.email,
        details: 'User authenticated via email and password.',
        ipAddress: ipAddress ?? null,
      },
    }),
  ]);

  const signed = signAccessToken({
    userId: user.id,
    organizationId: user.organizationId,
    roleCode: user.role.code,
    email: user.email,
  });

  return {
    token: signed.token,
    expiresInSeconds: signed.expiresInSeconds,
    user: mapPublicUser(user),
  };
}

export async function logoutUser(
  userId: string,
  organizationId: string,
  email: string,
  tokenPayload?: AccessTokenPayload,
  ipAddress?: string
): Promise<void> {
  if (tokenPayload) {
    revokeAccessToken(tokenPayload.jti, tokenPayload.exp);
  }

  const prisma = requireDatabase();
  await prisma.activityLog.create({
    data: {
      organizationId,
      actorId: userId,
      action: 'USER_LOGOUT',
      entityType: 'User',
      entityId: userId,
      entityLabel: email,
      details: 'User signed out and access token was revoked.',
      ipAddress: ipAddress ?? null,
    },
  });
}

export async function getCurrentUser(userId: string): Promise<PublicAuthUser> {
  const prisma = requireDatabase();
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      organizationId: true,
      employeeCode: true,
      fullName: true,
      email: true,
      jobTitle: true,
      isTechnician: true,
      accountStatus: true,
      avatarUrl: true,
      organization: { select: { name: true } },
      role: { select: { code: true, name: true } },
      department: { select: { name: true } },
    },
  });

  if (!user) {
    throw new AppError(404, 'USER_NOT_FOUND', 'User profile not found.');
  }

  return mapPublicUser(user);
}

export async function requestPasswordReset(emailInput: string): Promise<{ message: string }> {
  const prisma = requireDatabase();
  const email = emailInput.trim().toLowerCase();

  const user = await prisma.user.findFirst({
    where: { email, isActive: true, accountStatus: 'ACTIVE' },
    select: { id: true },
  });

  if (user) {
    const { tokenHash } = generateResetToken();
    const expiresAt = new Date(Date.now() + 30 * 60 * 1000);
    await prisma.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash,
        expiresAt,
      },
    });
    // Outbound SMTP email delivery is external to this environment.
    // Plaintext token is intentionally never logged or returned to clients.
  }

  return {
    message:
      'If an active account matches that email address, a password reset link has been queued. Email delivery activates once outbound SMTP is configured.',
  };
}

export async function confirmPasswordReset(token: string, newPassword: string): Promise<{ message: string }> {
  const prisma = requireDatabase();
  const tokenHash = hashResetToken(token.trim());

  const record = await prisma.passwordResetToken.findUnique({
    where: { tokenHash },
    select: { id: true, userId: true, expiresAt: true, usedAt: true },
  });

  if (!record || record.usedAt || record.expiresAt <= new Date()) {
    throw new AppError(400, 'INVALID_RESET_TOKEN', 'This password reset token is invalid or expired.');
  }

  await prisma.$transaction([
    prisma.user.update({
      where: { id: record.userId },
      data: { passwordHash: hashPassword(newPassword) },
    }),
    prisma.passwordResetToken.update({
      where: { id: record.id },
      data: { usedAt: new Date() },
    }),
  ]);

  return { message: 'Your password has been updated. Please sign in with your new credentials.' };
}
