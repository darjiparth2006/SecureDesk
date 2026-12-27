import { Router } from 'express';
import {
  addTechnicianSkillController,
  getTechnicianController,
  listTechniciansController,
  reassignQueueController,
  reassignQueueSchema,
  removeTechnicianSkillController,
  technicianListQuerySchema,
  updateTechnicianController,
  updateTechnicianSchema,
  upsertSkillSchema,
} from '../controllers/technicianController.ts';
import { requireRole } from '../middleware/auth.ts';
import { validateBody, validateQuery, validateUuidParam } from '../middleware/validate.ts';

const router = Router();

router.get(
  '/technicians',
  requireRole('ADMIN', 'TECHNICIAN'),
  validateQuery(technicianListQuerySchema),
  listTechniciansController
);
router.get(
  '/technicians/:id',
  requireRole('ADMIN', 'TECHNICIAN'),
  validateUuidParam('id'),
  getTechnicianController
);
router.patch(
  '/technicians/:id',
  requireRole('ADMIN', 'TECHNICIAN'),
  validateUuidParam('id'),
  validateBody(updateTechnicianSchema),
  updateTechnicianController
);
router.post(
  '/technicians/:id/skills',
  requireRole('ADMIN', 'TECHNICIAN'),
  validateUuidParam('id'),
  validateBody(upsertSkillSchema),
  addTechnicianSkillController
);
router.delete(
  '/technicians/:id/skills/:skillId',
  requireRole('ADMIN', 'TECHNICIAN'),
  validateUuidParam('id'),
  validateUuidParam('skillId'),
  removeTechnicianSkillController
);
router.post(
  '/technicians/:id/reassign',
  requireRole('ADMIN'),
  validateUuidParam('id'),
  validateBody(reassignQueueSchema),
  reassignQueueController
);

export default router;
