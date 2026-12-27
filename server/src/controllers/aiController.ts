import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import {
  analyzeTicketWithAi,
  draftTicketReplyWithAi,
  summarizeTicketHandoffWithAi,
} from '../services/aiService.ts';
import { sendSuccess } from '../utils/apiResponse.ts';

const commentContextSchema = z.object({
  authorName: z.string().trim().min(1).max(120),
  body: z.string().trim().min(1).max(2000),
  isInternal: z.boolean().optional(),
});

export const analyzeTicketAiSchema = z.object({
  ticketNumber: z.string().trim().max(32).optional(),
  subject: z.string().trim().min(3).max(200),
  description: z.string().trim().min(10).max(4000),
  category: z.string().trim().max(80).optional(),
  comments: z.array(commentContextSchema).max(12).optional(),
});

export const draftReplyAiSchema = analyzeTicketAiSchema.extend({
  tone: z.enum(['helpful', 'technical', 'concise']).default('helpful'),
});

export const summarizeHandoffAiSchema = analyzeTicketAiSchema;

export async function analyzeTicketAiController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await analyzeTicketWithAi(req.body);
    sendSuccess(res, data);
  } catch (error) {
    next(error);
  }
}

export async function draftReplyAiController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await draftTicketReplyWithAi(req.body);
    sendSuccess(res, data);
  } catch (error) {
    next(error);
  }
}

export async function summarizeHandoffAiController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await summarizeTicketHandoffWithAi(req.body);
    sendSuccess(res, data);
  } catch (error) {
    next(error);
  }
}
