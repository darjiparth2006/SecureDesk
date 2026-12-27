import { Router } from 'express';
import aiRoutes from './aiRoutes.ts';
import authRoutes from './authRoutes.ts';
import healthRoutes from './healthRoutes.ts';
import helpdeskRoutes from './helpdeskRoutes.ts';

const apiRouter = Router();

apiRouter.use(healthRoutes);
apiRouter.use('/auth', authRoutes);
apiRouter.use('/ai', aiRoutes);
apiRouter.use(helpdeskRoutes);

export default apiRouter;
