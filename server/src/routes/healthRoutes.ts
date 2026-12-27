import { Router } from 'express';
import { getDbHealth, getHealth } from '../controllers/healthController.ts';

const router = Router();

router.get('/health', getHealth);
router.get('/db/health', getDbHealth);

export default router;
