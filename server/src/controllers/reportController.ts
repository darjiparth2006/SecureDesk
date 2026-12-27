import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import type { AuthenticatedRequest } from '../middleware/auth.ts';
import {
  buildCsvDocument,
  exportReportDataset,
  getReportsOverview,
  type ReportRange,
} from '../services/reportService.ts';
import { sendSuccess } from '../utils/apiResponse.ts';

export const reportsOverviewQuerySchema = z.object({
  range: z.enum(['30d', '90d', '6m', '12m']).default('6m'),
});

export const reportsExportQuerySchema = z.object({
  dataset: z.enum(['tickets', 'assets', 'technicians']).default('tickets'),
  format: z.enum(['csv', 'json']).default('csv'),
  range: z.enum(['30d', '90d', '6m', '12m']).default('6m'),
});

export async function getReportsOverviewController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authReq = req as AuthenticatedRequest;
    const query = (
      req as Request & { validatedQuery?: z.infer<typeof reportsOverviewQuerySchema> }
    ).validatedQuery ?? { range: '6m' };
    const data = await getReportsOverview(
      authReq.authUser!.organizationId,
      query.range as ReportRange
    );
    sendSuccess(res, data);
  } catch (error) {
    next(error);
  }
}

export async function exportReportsController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authReq = req as AuthenticatedRequest;
    const query = (
      req as Request & { validatedQuery?: z.infer<typeof reportsExportQuerySchema> }
    ).validatedQuery ?? { dataset: 'tickets', format: 'csv', range: '6m' };

    const { headers, rows, filenameBase } = await exportReportDataset(
      authReq.authUser!.organizationId,
      query.dataset,
      query.range as ReportRange
    );

    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');

    if (query.format === 'json') {
      const records = rows.map((row) =>
        Object.fromEntries(headers.map((header, idx) => [header, row[idx] ?? null]))
      );
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${filenameBase}.json"`);
      res.status(200).send(JSON.stringify(records, null, 2));
      return;
    }

    const csv = buildCsvDocument(headers, rows);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filenameBase}.csv"`);
    res.status(200).send(csv);
  } catch (error) {
    next(error);
  }
}
