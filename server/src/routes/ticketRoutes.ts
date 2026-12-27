import { Router } from 'express';
import {
  addTicketAttachmentController,
  addTicketCommentController,
  assignTicketController,
  assignTicketSchema,
  createAttachmentMetadataSchema,
  createCommentSchema,
  createTicketController,
  createTicketSchema,
  deleteTicketController,
  getTicketController,
  getTicketMetaOptionsController,
  listTicketsController,
  ticketListQuerySchema,
  updateTicketController,
  updateTicketSchema,
} from '../controllers/ticketController.ts';
import { requireRole } from '../middleware/auth.ts';
import { validateBody, validateQuery, validateUuidParam } from '../middleware/validate.ts';

const router = Router();

router.get('/tickets', validateQuery(ticketListQuerySchema), listTicketsController);
router.get('/tickets/meta/options', getTicketMetaOptionsController);
router.get('/tickets/:id', validateUuidParam('id'), getTicketController);
router.post('/tickets', validateBody(createTicketSchema), createTicketController);
router.patch(
  '/tickets/:id',
  validateUuidParam('id'),
  validateBody(updateTicketSchema),
  updateTicketController
);
router.post(
  '/tickets/:id/assign',
  requireRole('ADMIN', 'TECHNICIAN'),
  validateUuidParam('id'),
  validateBody(assignTicketSchema),
  assignTicketController
);
router.post(
  '/tickets/:id/comments',
  validateUuidParam('id'),
  validateBody(createCommentSchema),
  addTicketCommentController
);
router.post(
  '/tickets/:id/attachments',
  validateUuidParam('id'),
  validateBody(createAttachmentMetadataSchema),
  addTicketAttachmentController
);
router.delete(
  '/tickets/:id',
  requireRole('ADMIN'),
  validateUuidParam('id'),
  deleteTicketController
);

export default router;
