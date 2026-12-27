import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { DEMO_TECHNICIANS } from '../../data/demoData';

export function TechnicianWorkloadCard() {
  return (
    <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 p-5">
      <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
        <div>
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
            Technician Workload
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Active capacity · DEMO DATA
          </p>
        </div>
        <Link
          to="/technicians"
          className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300 whitespace-nowrap"
        >
          Team
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>

      <div className="mt-4 space-y-4">
        {DEMO_TECHNICIANS.map((tech) => {
          const pct = Math.min(100, Math.round((tech.activeTickets / tech.maxCapacity) * 100));
          const barColor =
            pct >= 80 ? 'bg-amber-600' : pct >= 60 ? 'bg-blue-600' : 'bg-emerald-600';

          return (
            <div key={tech.id} className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <p className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {tech.fullName}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {tech.activeTickets} assigned · {tech.resolvedTickets} resolved
                  </p>
                </div>
                <span className="font-mono text-xs font-semibold text-slate-700 dark:text-slate-300 tabular-nums shrink-0">
                  {pct}% load
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                <div
                  className={`h-full rounded-full transition-all ${barColor}`}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
