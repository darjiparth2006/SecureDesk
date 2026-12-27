import { ArrowRight } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { DEMO_TICKETS } from '../../data/demoData';
import { formatDate } from '../../utils/formatters';
import { PriorityIndicator, TicketStatusIndicator } from '../common/StatusDisplay';

export function RecentTicketsTable() {
  const navigate = useNavigate();
  const recent = DEMO_TICKETS.slice(0, 6);

  return (
    <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 overflow-hidden">
      <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 px-5 py-4">
        <div>
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
            Recent Tickets
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Latest service requests · DEMO DATA
          </p>
        </div>
        <Link
          to="/tickets"
          className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300 whitespace-nowrap"
        >
          All tickets
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/80 dark:border-slate-800 dark:bg-slate-800/50 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              <th className="py-2.5 pl-5 pr-3 whitespace-nowrap">Ticket ID</th>
              <th className="py-2.5 px-3">Subject</th>
              <th className="py-2.5 px-3 whitespace-nowrap">Employee</th>
              <th className="py-2.5 px-3 whitespace-nowrap">Priority</th>
              <th className="py-2.5 px-3 whitespace-nowrap">Technician</th>
              <th className="py-2.5 px-3 whitespace-nowrap">Status</th>
              <th className="py-2.5 pl-3 pr-5 text-right whitespace-nowrap">Created</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {recent.map((ticket) => (
              <tr
                key={ticket.id}
                onClick={() => navigate(`/tickets/${ticket.ticketNumber}`)}
                className="cursor-pointer transition-colors hover:bg-slate-50/90 dark:hover:bg-slate-800/50"
              >
                <td className="py-3 pl-5 pr-3 font-mono font-medium text-blue-700 dark:text-blue-400 whitespace-nowrap tabular-nums">
                  {ticket.ticketNumber}
                </td>
                <td className="py-3 px-3 font-medium text-slate-900 dark:text-slate-100 max-w-xs truncate">
                  {ticket.subject}
                </td>
                <td className="py-3 px-3 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                  {ticket.requesterName}
                </td>
                <td className="py-3 px-3 whitespace-nowrap">
                  <PriorityIndicator priority={ticket.priority} />
                </td>
                <td className="py-3 px-3 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                  {ticket.assignedTechnician ?? 'Unassigned'}
                </td>
                <td className="py-3 px-3 whitespace-nowrap">
                  <TicketStatusIndicator status={ticket.status} />
                </td>
                <td className="py-3 pl-3 pr-5 text-right text-slate-500 dark:text-slate-400 whitespace-nowrap tabular-nums">
                  {formatDate(ticket.createdAt)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
