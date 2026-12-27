import type { NextFunction, Response } from 'express';
import { z } from 'zod';
import type { AuthenticatedRequest } from '../middleware/auth.ts';
import {
  confirmPasswordReset,
  getCurrentUser,
  loginUser,
  logoutUser,
  registerUser,
  requestPasswordReset,
} from '../services/authService.ts';
import { sendSuccess } from '../utils/apiResponse.ts';

export const registerSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name is required.').max(120),
  email: z.string().trim().email('Valid email address is required.').max(160),
  password: z
    .string()
    .min(10, 'Password must be at least 10 characters.')
    .max(128)
    .regex(/[A-Z]/, 'Include at least one uppercase letter.')
    .regex(/[0-9]/, 'Include at least one number.'),
  organizationSlug: z.string().trim().max(80).optional(),
});

export const loginSchema = z.object({
  email: z.string().trim().email('Valid email address is required.'),
  password: z.string().min(1, 'Password is required.').max(128),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Valid email address is required.'),
});

export const resetPasswordSchema = z.object({
  token: z.string().trim().min(32, 'Valid reset token is required.').max(256),
  newPassword: z
    .string()
    .min(10, 'Password must be at least 10 characters.')
    .max(128)
    .regex(/[A-Z]/, 'Include at least one uppercase letter.')
    .regex(/[0-9]/, 'Include at least one number.'),
});

export async function registerController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await registerUser(req.body, req.ip);
    sendSuccess(res, result, 201);
  } catch (error) {
    next(error);
  }
}

export async function loginController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await loginUser(req.body, req.ip);
    sendSuccess(res, result, 200);
  } catch (error) {
    next(error);
  }
}

export async function logoutController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (req.authUser) {
      await logoutUser(
        req.authUser.id,
        req.authUser.organizationId,
        req.authUser.email,
        req.authToken,
        req.ip
      );
    }
    sendSuccess(res, { message: 'Signed out successfully.' });
  } catch (error) {
    next(error);
  }
}

export async function meController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const user = await getCurrentUser(req.authUser!.id);
    sendSuccess(res, { user });
  } catch (error) {
    next(error);
  }
}

export async function forgotPasswordController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await requestPasswordReset(req.body.email);
    sendSuccess(res, result);
  } catch (error) {
    next(error);
  }
}

export async function resetPasswordController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await confirmPasswordReset(req.body.token, req.body.newPassword);
    sendSuccess(res, result);
  } catch (error) {
    next(error);
  }
}
