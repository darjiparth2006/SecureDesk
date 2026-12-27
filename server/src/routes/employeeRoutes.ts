import { Router } from 'express';
import {
  createDepartmentController,
  createDepartmentSchema,
  createEmployeeController,
  createEmployeeSchema,
  deactivateEmployeeController,
  deleteDepartmentController,
  employeeListQuerySchema,
  getEmployeeController,
  listDepartmentsController,
  listEmployeesController,
  updateDepartmentController,
  updateDepartmentSchema,
  updateEmployeeController,
  updateEmployeeSchema,
} from '../controllers/employeeController.ts';
import { requireRole } from '../middleware/auth.ts';
import { validateBody, validateQuery, validateUuidParam } from '../middleware/validate.ts';

const router = Router();

// Employee Management Routes
router.get(
  '/employees',
  requireRole('ADMIN', 'TECHNICIAN'),
  validateQuery(employeeListQuerySchema),
  listEmployeesController
);
router.get(
  '/employees/:id',
  requireRole('ADMIN', 'TECHNICIAN'),
  validateUuidParam('id'),
  getEmployeeController
);
router.post(
  '/employees',
  requireRole('ADMIN'),
  validateBody(createEmployeeSchema),
  createEmployeeController
);
router.patch(
  '/employees/:id',
  requireRole('ADMIN'),
  validateUuidParam('id'),
  validateBody(updateEmployeeSchema),
  updateEmployeeController
);
router.delete(
  '/employees/:id',
  requireRole('ADMIN'),
  validateUuidParam('id'),
  deactivateEmployeeController
);

// Department Management Routes
router.get('/departments', requireRole('ADMIN', 'TECHNICIAN'), listDepartmentsController);
router.post(
  '/departments',
  requireRole('ADMIN'),
  validateBody(createDepartmentSchema),
  createDepartmentController
);
router.patch(
  '/departments/:id',
  requireRole('ADMIN'),
  validateUuidParam('id'),
  validateBody(updateDepartmentSchema),
  updateDepartmentController
);
router.delete(
  '/departments/:id',
  requireRole('ADMIN'),
  validateUuidParam('id'),
  deleteDepartmentController
);

export default router;
