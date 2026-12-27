import { ArrowDownRight, ArrowUpRight, CheckCircle2, FolderOpen, Laptop, Ticket } from 'lucide-react';

interface SummaryMetric {
  id: string;
  label: string;
  value: number;
  trend: string;
  trendPositive: boolean;
  description: string;
  icon: typeof Ticket;
}

const SUMMARY_METRICS: SummaryMetric[] = [
  {
    id: 'total-tickets',
    label: 'Total Tickets',
    value: 148,
    trend: '+8.4% vs last month',
    trendPositive: true,
    description: 'All logged support requests',
    icon: Ticket,
  },
  {
    id: 'open-tickets',
    label: 'Open Tickets',
    value: 29,
    trend: '-12.1% vs last week',
    trendPositive: true,
    description: 'Active & awaiting triage',
    icon: FolderOpen,
  },
  {
    id: 'resolved-tickets',
    label: 'Resolved Tickets',
    value: 119,
    trend: '80.4% resolution rate',
    trendPositive: true,
    description: 'Closed within SLA targets',
    icon: CheckCircle2,
  },
  {
    id: 'total-assets',
    label: 'Total IT Assets',
    value: 386,
    trend: '14 renewals due soon',
    trendPositive: false,
    description: 'Tracked hardware endpoints',
    icon: Laptop,
  },
];

export function SummaryKpiGrid() {
  return (
    <section aria-label="Key metrics summary" className="space-y-3">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {SUMMARY_METRICS.map((metric) => {
        const Icon = metric.icon;
        return (
          <div
            key={metric.id}
            className="rounded-xl border border-slate-200 bg-white p-5 transition-colors hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {metric.label}
                </p>
                <p className="mt-2 font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100 tabular-nums">
                  {metric.value.toLocaleString()}
                </p>
              </div>
              <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 shrink-0">
                <Icon className="h-4 w-4" aria-hidden="true" />
              </div>
            </div>

            <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-100 dark:border-slate-800 pt-3 text-xs">
              <span className="text-slate-500 dark:text-slate-400 truncate">
                {metric.description}
              </span>
              <span
                className={`inline-flex items-center gap-0.5 font-medium whitespace-nowrap tabular-nums ${
                  metric.trendPositive
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-amber-700 dark:text-amber-400'
                }`}
              >
                {metric.trendPositive ? (
                  <ArrowUpRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                ) : (
                  <ArrowDownRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                )}
                {metric.trend}
              </span>
            </div>
          </div>
        );
      })}
      </div>

      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 px-5 py-3 text-xs">
        <div className="flex items-center gap-2">
          <span className="text-slate-500 dark:text-slate-400">In-Progress Tickets:</span>
          <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
            12
          </span>
        </div>
        <span aria-hidden="true" className="hidden sm:inline text-slate-200 dark:text-slate-700">
          |
        </span>
        <div className="flex items-center gap-2">
          <span className="text-slate-500 dark:text-slate-400">Active Employees:</span>
          <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
            214
          </span>
        </div>
        <span aria-hidden="true" className="hidden sm:inline text-slate-200 dark:text-slate-700">
          |
        </span>
        <div className="flex items-center gap-2">
          <span className="text-slate-500 dark:text-slate-400">Available Technicians:</span>
          <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
            4 / 4 on shift
          </span>
        </div>
        <span aria-hidden="true" className="hidden md:inline text-slate-200 dark:text-slate-700">
          |
        </span>
        <span className="text-slate-400 dark:text-slate-500">Sample figures · DEMO DATA</span>
      </div>
    </section>
  );
}
