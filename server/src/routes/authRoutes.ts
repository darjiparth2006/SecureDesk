import { Router } from 'express';
import {
  forgotPasswordController,
  forgotPasswordSchema,
  loginController,
  loginSchema,
  logoutController,
  meController,
  registerController,
  registerSchema,
  resetPasswordController,
  resetPasswordSchema,
} from '../controllers/authController.ts';
import { requireAuth } from '../middleware/auth.ts';
import { authRateLimiter } from '../middleware/rateLimiter.ts';
import { validateBody } from '../middleware/validate.ts';

const router = Router();

router.use(authRateLimiter);

router.post('/register', validateBody(registerSchema), registerController);
router.post('/login', validateBody(loginSchema), loginController);
router.post('/logout', requireAuth, logoutController);
router.get('/me', requireAuth, meController);
router.post('/password-reset/request', validateBody(forgotPasswordSchema), forgotPasswordController);
router.post('/password-reset/confirm', validateBody(resetPasswordSchema), resetPasswordController);

export default router;
