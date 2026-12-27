import { useQuery } from '@tanstack/react-query';
import { Download, FileJson } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { AppOutletContext } from '../components/layout/AppShell';
import { Button, Skeleton, useToast } from '../components/ui';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import {
  DEMO_ASSET_CATEGORY_DISTRIBUTION,
  DEMO_ASSETS,
  DEMO_PRIORITY_DISTRIBUTION,
  DEMO_TECHNICIANS,
  DEMO_TICKETS,
  DEMO_TICKET_TRENDS_MONTHLY,
  DEMO_TICKET_TRENDS_WEEKLY,
} from '../data/demoData';
import {
  downloadServerReportExportApi,
  fetchReportsOverviewApi,
  type ReportDataset,
  type ReportRange,
} from '../services/reportsApi';
import { downloadCsvRows, downloadJsonFile } from '../utils/export';

const RANGE_OPTIONS: Array<{ value: ReportRange; label: string }> = [
  { value: '30d', label: 'Last 30 days' },
  { value: '90d', label: 'Last 90 days' },
  { value: '6m', label: 'Last 6 months' },
  { value: '12m', label: 'Last 12 months' },
];

const PRIORITY_COLORS: Record<string, string> = {
  LOW: '#64748B',
  MEDIUM: '#2563EB',
  HIGH: '#D97706',
  CRITICAL: '#DC2626',
};

export function ReportsPage() {
  const { dbHealth } = useOutletContext<AppOutletContext>();
  const { token, isAuthenticated } = useAuth();
  const { resolvedTheme } = useTheme();
  const { showToast } = useToast();
  const isLiveMode = Boolean(dbHealth?.connected && isAuthenticated && token);
  const isDark = resolvedTheme === 'dark';

  const gridStroke = isDark ? '#1E293B' : '#E2E8F0';
  const axisStroke = isDark ? '#334155' : '#E2E8F0';
  const tickColor = isDark ? '#94A3B8' : '#64748B';
  const categoryTickColor = isDark ? '#CBD5E1' : '#475569';
  const assetBarFill = isDark ? '#38BDF8' : '#0F172A';
  const tooltipStyle = {
    backgroundColor: isDark ? '#0F172A' : '#FFFFFF',
    borderColor: isDark ? '#334155' : '#E2E8F0',
    color: isDark ? '#F1F5F9' : '#0F172A',
    borderRadius: '8px',
    fontSize: '12px',
  };
  const legendStyle = {
    fontSize: '12px',
    paddingTop: '8px',
    color: isDark ? '#CBD5E1' : '#475569',
  };

  const [range, setRange] = useState<ReportRange>('6m');
  const [exportDataset, setExportDataset] = useState<ReportDataset>('tickets');
  const [exporting, setExporting] = useState<'csv' | 'json' | null>(null);

  const reportsQuery = useQuery({
    queryKey: ['reports', 'overview', range],
    queryFn: async () => {
      const result = await fetchReportsOverviewApi(token, range);
      if (!result.ok) throw new Error(result.message);
      return result.data;
    },
    enabled: isLiveMode,
  });

  const demoCategories = useMemo(() => {
    const counts = new Map<string, number>();
    for (const t of DEMO_TICKETS) {
      counts.set(t.category, (counts.get(t.category) ?? 0) + 1);
    }
    return [...counts.entries()]
      .map(([category, count]) => ({ category, count }))
      .sort((a, b) => b.count - a.count);
  }, []);

  const demoTechPerformance = useMemo(
    () =>
      DEMO_TECHNICIANS.map((tech) => ({
        id: tech.id,
        name: tech.fullName.split(' ')[0],
        resolved: tech.resolvedTickets,
        active: tech.activeTickets,
        avgResolutionHours: tech.avgResolutionHours,
      })),
    []
  );

  const kpis = isLiveMode && reportsQuery.data
    ? reportsQuery.data.kpis
    : {
        totalTickets: DEMO_TICKETS.length,
        resolvedTickets: DEMO_TICKETS.filter(
          (t) => t.status === 'RESOLVED' || t.status === 'CLOSED'
        ).length,
        avgResolutionHours: 3.3,
        firstContactRate: 68.5,
        slaComplianceRate: 94.2,
        fleetHealthRate: 91.4,
        totalAssets: 386,
        expiringWarranties: DEMO_ASSETS.filter((a) => a.warrantyStatus !== 'ACTIVE').length,
      };

  const trends =
    isLiveMode && reportsQuery.data
      ? reportsQuery.data.trends
      : range === '30d'
        ? DEMO_TICKET_TRENDS_WEEKLY
        : DEMO_TICKET_TRENDS_MONTHLY;

  const categories =
    isLiveMode && reportsQuery.data ? reportsQuery.data.categories : demoCategories;

  const priorities =
    isLiveMode && reportsQuery.data
      ? reportsQuery.data.priorities.map((p) => ({
          name: p.priority.charAt(0) + p.priority.slice(1).toLowerCase(),
          value: p.count,
          color: PRIORITY_COLORS[p.priority] ?? '#64748B',
        }))
      : DEMO_PRIORITY_DISTRIBUTION;

  const techPerformance =
    isLiveMode && reportsQuery.data
      ? reportsQuery.data.technicianPerformance.map((t) => ({
          ...t,
          name: t.name.split(' ')[0],
        }))
      : demoTechPerformance;

  const assetDistribution =
    isLiveMode && reportsQuery.data
      ? reportsQuery.data.assetDistribution
      : DEMO_ASSET_CATEGORY_DISTRIBUTION;

  const handleExport = async (format: 'csv' | 'json') => {
    setExporting(format);
    if (isLiveMode) {
      const result = await downloadServerReportExportApi(token, {
        dataset: exportDataset,
        format,
        range,
      });
      setExporting(null);
      if (!result.ok) {
        showToast({ tone: 'error', title: 'Export Failed', description: result.message });
        return;
      }
      showToast({
        tone: 'success',
        title: 'Report Exported',
        description: `Downloaded ${exportDataset} (${range}) as ${format.toUpperCase()}.`,
      });
      return;
    }

    // Honest DEMO DATA client-side export
    if (exportDataset === 'tickets') {
      const headers = ['Ticket Number', 'Subject', 'Category', 'Priority', 'Status', 'Requester', 'Technician', 'Created At'];
      const rows = DEMO_TICKETS.map((t) => [
        t.ticketNumber,
        t.subject,
        t.category,
        t.priority,
        t.status,
        t.requesterName,
        t.assignedTechnician ?? 'Unassigned',
        t.createdAt,
      ]);
      if (format === 'csv') {
        downloadCsvRows(`securedesk-demo-tickets-${range}.csv`, headers, rows);
      } else {
        downloadJsonFile(`securedesk-demo-tickets-${range}.json`, DEMO_TICKETS);
      }
    } else if (exportDataset === 'assets') {
      const headers = ['Asset Tag', 'Serial Number', 'Device Name', 'Type', 'Condition', 'Assigned To', 'Warranty Status', 'Warranty Expires'];
      const rows = DEMO_ASSETS.map((a) => [
        a.assetTag,
        a.serialNumber,
        a.deviceName,
        a.deviceType,
        a.condition,
        a.assignedEmployee ?? 'Unassigned',
        a.warrantyStatus,
        a.warrantyExpiresAt,
      ]);
      if (format === 'csv') {
        downloadCsvRows('securedesk-demo-assets.csv', headers, rows);
      } else {
        downloadJsonFile('securedesk-demo-assets.json', DEMO_ASSETS);
      }
    } else {
      const headers = ['Technician', 'Role', 'Active Tickets', 'Resolved Tickets', 'Avg Resolution Hours'];
      const rows = DEMO_TECHNICIANS.map((t) => [
        t.fullName,
        t.roleTitle,
        t.activeTickets,
        t.resolvedTickets,
        t.avgResolutionHours,
      ]);
      if (format === 'csv') {
        downloadCsvRows(`securedesk-demo-technicians-${range}.csv`, headers, rows);
      } else {
        downloadJsonFile(`securedesk-demo-technicians-${range}.json`, DEMO_TECHNICIANS);
      }
    }
    setExporting(null);
    showToast({
      tone: 'info',
      title: 'Demo Report Exported',
      description: `Downloaded sample ${exportDataset} data as ${format.toUpperCase()}.`,
    });
  };

  return (
    <div className="space-y-6">
      {/* Header + Controls */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
            Reports &amp; Analytics
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {isLiveMode
              ? 'Live PostgreSQL aggregations, SLA performance, and safe data exports'
              : 'SLA benchmarks, technician throughput, and asset fleet composition · DEMO DATA'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={range}
            onChange={(e) => setRange(e.target.value as ReportRange)}
            aria-label="Select report time window"
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:focus:border-blue-500"
          >
            {RANGE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          <select
            value={exportDataset}
            onChange={(e) => setExportDataset(e.target.value as ReportDataset)}
            aria-label="Select dataset to export"
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:focus:border-blue-500"
          >
            <option value="tickets">Tickets Dataset</option>
            <option value="assets">Assets Dataset</option>
            <option value="technicians">Technicians Dataset</option>
          </select>

          <Button
            variant="secondary"
            size="sm"
            isLoading={exporting === 'csv'}
            onClick={() => void handleExport('csv')}
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Export CSV
          </Button>
          <Button
            variant="secondary"
            size="sm"
            isLoading={exporting === 'json'}
            onClick={() => void handleExport('json')}
          >
            <FileJson className="h-3.5 w-3.5" aria-hidden="true" />
            JSON
          </Button>
        </div>
      </div>

      {isLiveMode && reportsQuery.isLoading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
        </div>
      ) : isLiveMode && reportsQuery.isError ? (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
          {(reportsQuery.error as Error).message}
        </div>
      ) : (
        <>
          {/* Resolution Statistics Strip */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Mean Time to Resolve</p>
              <p className="mt-2 font-display text-2xl font-bold text-slate-900 tabular-nums dark:text-slate-100">
                {kpis.avgResolutionHours}h
              </p>
              <p className="mt-1 text-xs text-emerald-700 font-medium dark:text-emerald-400">
                {kpis.resolvedTickets} of {kpis.totalTickets} resolved
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">First-Hour Resolution</p>
              <p className="mt-2 font-display text-2xl font-bold text-slate-900 tabular-nums dark:text-slate-100">
                {kpis.firstContactRate}%
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Resolved within 60 minutes</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">SLA Compliance Rate</p>
              <p className="mt-2 font-display text-2xl font-bold text-slate-900 tabular-nums dark:text-slate-100">
                {kpis.slaComplianceRate}%
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Active + resolved tickets</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Hardware Fleet Health</p>
              <p className="mt-2 font-display text-2xl font-bold text-slate-900 tabular-nums dark:text-slate-100">
                {kpis.fleetHealthRate}%
              </p>
              <p className="mt-1 text-xs text-amber-700 font-medium dark:text-amber-400">
                {kpis.expiringWarranties} expiring / expired warranties
              </p>
            </div>
          </div>

          {/* Ticket Trends + Priority Mix */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-2 dark:border-slate-800 dark:bg-slate-900">
              <div className="pb-4 border-b border-slate-100 dark:border-slate-800">
                <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Ticket Volume Trends
                </h3>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Opened vs. resolved volume ({RANGE_OPTIONS.find((r) => r.value === range)?.label})
                  {isLiveMode ? '' : ' · DEMO DATA'}
                </p>
              </div>
              <div className="mt-4 h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={trends} margin={{ top: 8, right: 16, left: -12, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={{ fill: tickColor, fontSize: 12 }}
                      axisLine={{ stroke: axisStroke }}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fill: tickColor, fontSize: 12 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Legend wrapperStyle={legendStyle} />
                    <Line
                      type="monotone"
                      dataKey="opened"
                      name="Opened"
                      stroke="#2563EB"
                      strokeWidth={2.25}
                      dot={{ r: 3.5 }}
                    />
                    <Line
                      type="monotone"
                      dataKey="resolved"
                      name="Resolved"
                      stroke="#16A34A"
                      strokeWidth={2.25}
                      dot={{ r: 3.5 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <div className="pb-4 border-b border-slate-100 dark:border-slate-800">
                <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Priority Breakdown
                </h3>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Distribution across severity levels
                  {isLiveMode ? '' : ' · DEMO DATA'}
                </p>
              </div>
              <div className="mt-4 h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={priorities}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={52}
                      outerRadius={82}
                      paddingAngle={3}
                    >
                      {priorities.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={tooltipStyle} />
                    <Legend wrapperStyle={{ fontSize: '12px', color: isDark ? '#CBD5E1' : '#475569' }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Categories, Technician Performance & Asset Distribution */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <div className="pb-4 border-b border-slate-100 dark:border-slate-800">
                <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Top Ticket Categories
                </h3>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Request volume by category{isLiveMode ? '' : ' · DEMO DATA'}
                </p>
              </div>
              <div className="mt-4 h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={categories}
                    layout="vertical"
                    margin={{ top: 4, right: 16, left: 12, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} horizontal={false} />
                    <XAxis
                      type="number"
                      tick={{ fill: tickColor, fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      dataKey="category"
                      type="category"
                      width={110}
                      tick={{ fill: categoryTickColor, fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Bar dataKey="count" name="Tickets" fill="#2563EB" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <div className="pb-4 border-b border-slate-100 dark:border-slate-800">
                <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Technician Throughput
                </h3>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Resolved vs. active assignments{isLiveMode ? '' : ' · DEMO DATA'}
                </p>
              </div>
              <div className="mt-4 h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={techPerformance}
                    margin={{ top: 8, right: 12, left: -16, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                    <XAxis
                      dataKey="name"
                      tick={{ fill: tickColor, fontSize: 12 }}
                      axisLine={{ stroke: axisStroke }}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fill: tickColor, fontSize: 12 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Legend wrapperStyle={legendStyle} />
                    <Bar dataKey="resolved" name="Resolved" fill="#16A34A" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="active" name="Active" fill="#2563EB" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <div className="pb-4 border-b border-slate-100 dark:border-slate-800">
                <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Asset Distribution
                </h3>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {kpis.totalAssets} total tracked endpoints{isLiveMode ? '' : ' · DEMO DATA'}
                </p>
              </div>
              <div className="mt-4 h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={assetDistribution}
                    margin={{ top: 8, right: 12, left: -16, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                    <XAxis
                      dataKey="type"
                      tick={{ fill: tickColor, fontSize: 11 }}
                      axisLine={{ stroke: axisStroke }}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fill: tickColor, fontSize: 12 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Bar dataKey="count" name="Units" fill={assetBarFill} radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
