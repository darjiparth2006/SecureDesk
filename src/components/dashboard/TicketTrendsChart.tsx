import { useState } from 'react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useTheme } from '../../contexts/ThemeContext';
import { DEMO_TICKET_TRENDS_MONTHLY, DEMO_TICKET_TRENDS_WEEKLY } from '../../data/demoData';

export function TicketTrendsChart() {
  const [timeframe, setTimeframe] = useState<'weekly' | 'monthly'>('weekly');
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === 'dark';
  const data = timeframe === 'weekly' ? DEMO_TICKET_TRENDS_WEEKLY : DEMO_TICKET_TRENDS_MONTHLY;

  const gridStroke = isDark ? '#334155' : '#E2E8F0';
  const tickColor = isDark ? '#94A3B8' : '#64748B';

  return (
    <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
        <div>
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
            Ticket Analytics
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Opened vs. resolved volume · DEMO DATA
          </p>
        </div>

        <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800 p-0.5">
          <button
            type="button"
            onClick={() => setTimeframe('weekly')}
            className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
              timeframe === 'weekly'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
            }`}
          >
            Weekly
          </button>
          <button
            type="button"
            onClick={() => setTimeframe('monthly')}
            className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
              timeframe === 'monthly'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
            }`}
          >
            Monthly
          </button>
        </div>
      </div>

      <div className="mt-4 h-72 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
            <XAxis
              dataKey="label"
              tick={{ fill: tickColor, fontSize: 12 }}
              axisLine={{ stroke: gridStroke }}
              tickLine={false}
            />
            <YAxis
              tick={{ fill: tickColor, fontSize: 12 }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              contentStyle={{
                backgroundColor: isDark ? '#0F172A' : '#FFFFFF',
                borderColor: gridStroke,
                color: isDark ? '#F1F5F9' : '#0F172A',
                borderRadius: '8px',
                fontSize: '12px',
              }}
            />
            <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px', color: tickColor }} />
            <Line
              type="monotone"
              dataKey="opened"
              name="Opened Tickets"
              stroke={isDark ? '#60A5FA' : '#2563EB'}
              strokeWidth={2.25}
              dot={{ r: 3.5, fill: isDark ? '#60A5FA' : '#2563EB' }}
              activeDot={{ r: 5 }}
            />
            <Line
              type="monotone"
              dataKey="resolved"
              name="Resolved Tickets"
              stroke={isDark ? '#4ADE80' : '#16A34A'}
              strokeWidth={2.25}
              dot={{ r: 3.5, fill: isDark ? '#4ADE80' : '#16A34A' }}
              activeDot={{ r: 5 }}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
