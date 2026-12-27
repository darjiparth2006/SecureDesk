import { ArrowRight, CheckCircle2, Laptop, PlusCircle, UserCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { DEMO_ACTIVITY_LOGS } from '../../data/demoData';
import type { ActivityAction } from '../../types/helpdesk';
import { formatRelativeTime } from '../../utils/formatters';

function getActionMeta(action: ActivityAction) {
  switch (action) {
    case 'TICKET_CREATED':
      return { icon: PlusCircle, color: 'text-blue-600 dark:text-blue-400', label: 'Ticket created' };
    case 'TICKET_ASSIGNED':
      return { icon: UserCheck, color: 'text-indigo-600 dark:text-indigo-400', label: 'Ticket assigned' };
    case 'STATUS_CHANGED':
      return { icon: CheckCircle2, color: 'text-emerald-600 dark:text-emerald-400', label: 'Status changed' };
    case 'ASSET_REGISTERED':
    case 'ASSET_ASSIGNED':
      return { icon: Laptop, color: 'text-slate-600 dark:text-slate-400', label: 'Asset updated' };
    default:
      return { icon: CheckCircle2, color: 'text-slate-600 dark:text-slate-400', label: 'Activity' };
  }
}

export function RecentActivityCard() {
  const recent = DEMO_ACTIVITY_LOGS.slice(0, 5);

  return (
    <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 p-5">
      <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
        <div>
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
            Recent Activity
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Operational events · DEMO DATA
          </p>
        </div>
        <Link
          to="/activity"
          className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300 whitespace-nowrap"
        >
          Full log
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>

      <ul className="mt-2 divide-y divide-slate-100 dark:divide-slate-800">
        {recent.map((item) => {
          const meta = getActionMeta(item.action);
          const Icon = meta.icon;
          return (
            <li key={item.id} className="flex items-start gap-3 py-3">
              <div className="mt-0.5 flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800 shrink-0">
                <Icon className={`h-3.5 w-3.5 ${meta.color}`} aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs text-slate-800 dark:text-slate-200 leading-relaxed">
                  {item.summary}
                </p>
                <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    {meta.label}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{item.actorName}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono text-slate-600 dark:text-slate-300">
                    {item.relatedRecordId}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{formatRelativeTime(item.createdAt)}</span>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
