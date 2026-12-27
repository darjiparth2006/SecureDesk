import { rateLimit } from 'express-rate-limit';
import { Router, type NextFunction, type Request, type Response } from 'express';
import { env } from '../config/env.ts';
import {
  analyzeTicketAiController,
  analyzeTicketAiSchema,
  draftReplyAiController,
  draftReplyAiSchema,
  summarizeHandoffAiController,
  summarizeHandoffAiSchema,
} from '../controllers/aiController.ts';
import { requireAuth } from '../middleware/auth.ts';
import { validateBody } from '../middleware/validate.ts';

const aiRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: 'RATE_LIMITED',
      message: 'Too many AI assistant requests. Please wait a few minutes and try again.',
    },
  },
});

function requireAuthIfDbConnected(req: Request, res: Response, next: NextFunction): void {
  if (!env.hasDatabaseUrl) {
    next();
    return;
  }
  requireAuth(req, res, next);
}

const router = Router();

router.use(aiRateLimiter);
router.use(requireAuthIfDbConnected);

router.post('/analyze-ticket', validateBody(analyzeTicketAiSchema), analyzeTicketAiController);
router.post('/draft-reply', validateBody(draftReplyAiSchema), draftReplyAiController);
router.post(
  '/summarize-ticket',
  validateBody(summarizeHandoffAiSchema),
  summarizeHandoffAiController
);

export default router;
