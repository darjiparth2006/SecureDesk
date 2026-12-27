import { Router } from 'express';
import {
  assetListQuerySchema,
  assignAssetController,
  assignAssetSchema,
  createAssetController,
  createAssetSchema,
  getAssetController,
  getAssetMetaOptionsController,
  listAssetsController,
  retireAssetController,
  retireAssetSchema,
  returnAssetController,
  returnAssetSchema,
  updateAssetController,
  updateAssetSchema,
} from '../controllers/assetController.ts';
import { requireRole } from '../middleware/auth.ts';
import { validateBody, validateQuery, validateUuidParam } from '../middleware/validate.ts';

const router = Router();

router.get('/assets', validateQuery(assetListQuerySchema), listAssetsController);
router.get(
  '/assets/meta/options',
  requireRole('ADMIN', 'TECHNICIAN'),
  getAssetMetaOptionsController
);
router.get('/assets/:id', validateUuidParam('id'), getAssetController);
router.post(
  '/assets',
  requireRole('ADMIN', 'TECHNICIAN'),
  validateBody(createAssetSchema),
  createAssetController
);
router.patch(
  '/assets/:id',
  requireRole('ADMIN', 'TECHNICIAN'),
  validateUuidParam('id'),
  validateBody(updateAssetSchema),
  updateAssetController
);
router.post(
  '/assets/:id/assign',
  requireRole('ADMIN', 'TECHNICIAN'),
  validateUuidParam('id'),
  validateBody(assignAssetSchema),
  assignAssetController
);
router.post(
  '/assets/:id/return',
  requireRole('ADMIN', 'TECHNICIAN'),
  validateUuidParam('id'),
  validateBody(returnAssetSchema),
  returnAssetController
);
router.post(
  '/assets/:id/retire',
  requireRole('ADMIN'),
  validateUuidParam('id'),
  validateBody(retireAssetSchema),
  retireAssetController
);

export default router;
