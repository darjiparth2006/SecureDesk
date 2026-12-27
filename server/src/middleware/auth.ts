import type { NextFunction, Request, Response } from 'express';
import { isDatabaseConfigured } from '../config/prisma.ts';
import { requireDatabase } from '../services/databaseService.ts';
import { AppError } from '../utils/apiResponse.ts';
import { verifyAccessToken, type AccessTokenPayload } from '../utils/security.ts';

export interface AuthenticatedUser {
  id: string;
  organizationId: string;
  roleCode: string;
  roleName: string;
  email: string;
  fullName: string;
  employeeCode: string;
  isTechnician: boolean;
}

export type AuthenticatedRequest = Request & {
  authUser?: AuthenticatedUser;
  authToken?: AccessTokenPayload;
};

function extractBearerToken(req: Request): string | null {
  const header = req.header('authorization');
  if (!header) return null;
  const [scheme, value] = header.split(' ');
  if (!scheme || scheme.toLowerCase() !== 'bearer' || !value) return null;
  return value.trim();
}

export async function requireAuth(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const token = extractBearerToken(req);
    if (!token) {
      next(new AppError(401, 'UNAUTHORIZED', 'Authentication is required to access this resource.'));
      return;
    }

    const payload = verifyAccessToken(token);
    if (!payload) {
      next(new AppError(401, 'INVALID_TOKEN', 'Your session token is invalid or has expired.'));
      return;
    }

    const prisma = requireDatabase();
    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      select: {
        id: true,
        organizationId: true,
        email: true,
        fullName: true,
        employeeCode: true,
        isTechnician: true,
        isActive: true,
        accountStatus: true,
        role: { select: { code: true, name: true } },
      },
    });

    if (!user || !user.isActive || user.accountStatus !== 'ACTIVE') {
      next(new AppError(403, 'ACCOUNT_INACTIVE', 'Your account is not active.'));
      return;
    }

    req.authUser = {
      id: user.id,
      organizationId: user.organizationId,
      roleCode: user.role.code.toUpperCase(),
      roleName: user.role.name,
      email: user.email,
      fullName: user.fullName,
      employeeCode: user.employeeCode,
      isTechnician: user.isTechnician,
    };
    req.authToken = payload;
    next();
  } catch (error) {
    next(error);
  }
}

export function requireAuthWhenDbConfigured(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  if (!isDatabaseConfigured()) {
    next(
      new AppError(
        503,
        'DATABASE_NOT_CONFIGURED',
        'PostgreSQL database is not configured. Set DATABASE_URL in server environment variables to query live records.'
      )
    );
    return;
  }
  void requireAuth(req, res, next);
}

export function requireRole(...allowedRoles: string[]) {
  const normalizedAllowed = allowedRoles.map((r) => r.toUpperCase());
  return (req: AuthenticatedRequest, _res: Response, next: NextFunction): void => {
    if (!req.authUser) {
      next(new AppError(401, 'UNAUTHORIZED', 'Authentication is required.'));
      return;
    }
    if (!normalizedAllowed.includes(req.authUser.roleCode)) {
      next(
        new AppError(
          403,
          'FORBIDDEN',
          'You do not have permission to perform this action.'
        )
      );
      return;
    }
    next();
  };
}
