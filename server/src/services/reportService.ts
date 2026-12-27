import { requireDatabase } from './databaseService.ts';
import { computeTicketSlaStatus } from './slaService.ts';

export type ReportRange = '30d' | '90d' | '6m' | '12m';

/**
 * Protects exported CSV files against spreadsheet formula injection (=, +, -, @, tab, CR)
 * while applying RFC 4180 quoting.
 */
export function escapeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(neutralized)) {
    return `"${neutralized.replace(/"/g, '""')}"`;
  }
  return neutralized;
}

export function buildCsvDocument(headers: string[], rows: Array<Array<unknown>>): string {
  const headerLine = headers.map(escapeCsvCell).join(',');
  const dataLines = rows.map((row) => row.map(escapeCsvCell).join(','));
  return [headerLine, ...dataLines].join('\r\n');
}

function getRangeStart(range: ReportRange, now = new Date()): Date {
  const start = new Date(now);
  if (range === '30d') start.setDate(start.getDate() - 30);
  else if (range === '90d') start.setDate(start.getDate() - 90);
  else if (range === '6m') start.setMonth(start.getMonth() - 6);
  else start.setMonth(start.getMonth() - 12);
  return start;
}

function formatMonthKey(date: Date): string {
  return date.toLocaleString('en-US', { month: 'short', year: '2-digit' });
}

export async function getReportsOverview(organizationId: string, range: ReportRange = '6m') {
  const prisma = requireDatabase();
  const now = new Date();
  const since = getRangeStart(range, now);

  const [tickets, assets, technicians] = await Promise.all([
    prisma.ticket.findMany({
      where: { organizationId, createdAt: { gte: since } },
      select: {
        id: true,
        status: true,
        priority: true,
        category: true,
        createdAt: true,
        dueAt: true,
        resolvedAt: true,
        closedAt: true,
        resolutionMinutes: true,
        firstResponseAt: true,
        assigneeId: true,
      },
      orderBy: { createdAt: 'asc' },
    }),
    prisma.asset.findMany({
      where: { organizationId },
      select: {
        deviceType: true,
        status: true,
        warrantyStatus: true,
        condition: true,
      },
    }),
    prisma.user.findMany({
      where: { organizationId, isTechnician: true, isActive: true },
      select: {
        id: true,
        fullName: true,
        assignedTickets: {
          where: { createdAt: { gte: since } },
          select: { status: true, resolutionMinutes: true },
        },
      },
      orderBy: { fullName: 'asc' },
    }),
  ]);

  let totalResolutionMinutes = 0;
  let resolvedWithDuration = 0;
  let resolvedCount = 0;
  let firstContactCount = 0;
  let slaCompliantCount = 0;
  let slaMeasuredCount = 0;

  const monthlyMap = new Map<string, { label: string; opened: number; resolved: number }>();
  const categoryMap = new Map<string, number>();
  const priorityMap = new Map<string, number>([
    ['LOW', 0],
    ['MEDIUM', 0],
    ['HIGH', 0],
    ['CRITICAL', 0],
  ]);

  for (const t of tickets) {
    const monthKey = formatMonthKey(t.createdAt);
    const bucket = monthlyMap.get(monthKey) ?? { label: monthKey, opened: 0, resolved: 0 };
    bucket.opened += 1;
    if (t.status === 'RESOLVED' || t.status === 'CLOSED') {
      bucket.resolved += 1;
      resolvedCount += 1;
      if (t.resolutionMinutes !== null && t.resolutionMinutes > 0) {
        totalResolutionMinutes += t.resolutionMinutes;
        resolvedWithDuration += 1;
        if (t.resolutionMinutes <= 60) firstContactCount += 1;
      }
    }
    monthlyMap.set(monthKey, bucket);

    categoryMap.set(t.category, (categoryMap.get(t.category) ?? 0) + 1);
    priorityMap.set(t.priority, (priorityMap.get(t.priority) ?? 0) + 1);

    const sla = computeTicketSlaStatus({
      status: t.status,
      createdAt: t.createdAt,
      dueAt: t.dueAt,
      resolvedAt: t.resolvedAt,
      closedAt: t.closedAt,
      now,
    });
    if (sla.state !== 'UNTRACKED') {
      slaMeasuredCount += 1;
      if (sla.state === 'ON_TRACK' || sla.state === 'MET' || sla.state === 'PAUSED') {
        slaCompliantCount += 1;
      }
    }
  }

  const avgResolutionHours =
    resolvedWithDuration > 0
      ? Number((totalResolutionMinutes / resolvedWithDuration / 60).toFixed(1))
      : 0;
  const firstContactRate =
    resolvedCount > 0 ? Number(((firstContactCount / resolvedCount) * 100).toFixed(1)) : 0;
  const slaComplianceRate =
    slaMeasuredCount > 0
      ? Number(((slaCompliantCount / slaMeasuredCount) * 100).toFixed(1))
      : 100;

  const assetTypeCounts = new Map<string, number>();
  let healthyAssets = 0;
  let expiringWarranties = 0;
  for (const a of assets) {
    assetTypeCounts.set(a.deviceType, (assetTypeCounts.get(a.deviceType) ?? 0) + 1);
    if (a.condition !== 'NEEDS_REPAIR' && a.condition !== 'RETIRED') {
      healthyAssets += 1;
    }
    if (a.warrantyStatus === 'EXPIRING_SOON' || a.warrantyStatus === 'EXPIRED') {
      expiringWarranties += 1;
    }
  }

  const fleetHealthRate =
    assets.length > 0 ? Number(((healthyAssets / assets.length) * 100).toFixed(1)) : 100;

  return {
    range,
    generatedAt: now.toISOString(),
    kpis: {
      totalTickets: tickets.length,
      resolvedTickets: resolvedCount,
      avgResolutionHours,
      firstContactRate,
      slaComplianceRate,
      fleetHealthRate,
      totalAssets: assets.length,
      expiringWarranties,
    },
    trends: [...monthlyMap.values()],
    categories: [...categoryMap.entries()]
      .map(([category, count]) => ({ category, count }))
      .sort((a, b) => b.count - a.count),
    priorities: [...priorityMap.entries()].map(([priority, count]) => ({ priority, count })),
    technicianPerformance: technicians.map((tech) => {
      const resolved = tech.assignedTickets.filter(
        (t) => t.status === 'RESOLVED' || t.status === 'CLOSED'
      ).length;
      const active = tech.assignedTickets.length - resolved;
      const durations = tech.assignedTickets
        .map((t) => t.resolutionMinutes)
        .filter((m): m is number => m !== null && m > 0);
      const avgHours =
        durations.length > 0
          ? Number((durations.reduce((sum, v) => sum + v, 0) / durations.length / 60).toFixed(1))
          : 0;
      return {
        id: tech.id,
        name: tech.fullName,
        resolved,
        active,
        avgResolutionHours: avgHours,
      };
    }),
    assetDistribution: [...assetTypeCounts.entries()].map(([type, count]) => ({ type, count })),
  };
}

export async function exportReportDataset(
  organizationId: string,
  dataset: 'tickets' | 'assets' | 'technicians',
  range: ReportRange = '6m'
) {
  const prisma = requireDatabase();
  const since = getRangeStart(range);

  if (dataset === 'tickets') {
    const tickets = await prisma.ticket.findMany({
      where: { organizationId, createdAt: { gte: since } },
      orderBy: { createdAt: 'desc' },
      include: {
        requester: { select: { fullName: true, email: true } },
        assignee: { select: { fullName: true } },
      },
    });
    const headers = [
      'Ticket Number',
      'Subject',
      'Category',
      'Priority',
      'Status',
      'Requester',
      'Requester Email',
      'Technician',
      'Created At',
      'Due At',
      'Resolved At',
      'Resolution Minutes',
    ];
    const rows = tickets.map((t) => [
      t.ticketNumber,
      t.subject,
      t.category,
      t.priority,
      t.status,
      t.requester.fullName,
      t.requester.email,
      t.assignee?.fullName ?? 'Unassigned',
      t.createdAt.toISOString(),
      t.dueAt?.toISOString() ?? '',
      t.resolvedAt?.toISOString() ?? '',
      t.resolutionMinutes ?? '',
    ]);
    return { headers, rows, filenameBase: `securedesk-tickets-${range}` };
  }

  if (dataset === 'assets') {
    const assets = await prisma.asset.findMany({
      where: { organizationId },
      orderBy: { assetTag: 'asc' },
      include: {
        assignedTo: { select: { fullName: true, employeeCode: true } },
      },
    });
    const headers = [
      'Asset Tag',
      'Serial Number',
      'Device Name',
      'Type',
      'Status',
      'Condition',
      'Assigned To',
      'Employee Code',
      'Warranty Status',
      'Warranty Expires',
      'Purchase Date',
    ];
    const rows = assets.map((a) => [
      a.assetTag,
      a.serialNumber,
      a.deviceName,
      a.deviceType,
      a.status,
      a.condition,
      a.assignedTo?.fullName ?? 'Unassigned',
      a.assignedTo?.employeeCode ?? '',
      a.warrantyStatus,
      a.warrantyExpiresAt?.toISOString().slice(0, 10) ?? '',
      a.purchaseDate.toISOString().slice(0, 10),
    ]);
    return { headers, rows, filenameBase: 'securedesk-assets' };
  }

  const report = await getReportsOverview(organizationId, range);
  const headers = ['Technician', 'Resolved Tickets', 'Active Tickets', 'Avg Resolution Hours'];
  const rows = report.technicianPerformance.map((t) => [
    t.name,
    t.resolved,
    t.active,
    t.avgResolutionHours,
  ]);
  return { headers, rows, filenameBase: `securedesk-technicians-${range}` };
}
