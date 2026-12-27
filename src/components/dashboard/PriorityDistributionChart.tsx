import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { useTheme } from '../../contexts/ThemeContext';
import { DEMO_PRIORITY_DISTRIBUTION } from '../../data/demoData';

export function PriorityDistributionChart() {
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === 'dark';
  const total = DEMO_PRIORITY_DISTRIBUTION.reduce((acc, item) => acc + item.value, 0);

  return (
    <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 p-5 flex flex-col">
      <div className="pb-4 border-b border-slate-100 dark:border-slate-800">
        <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
          Ticket Distribution
        </h2>
        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
          Breakdown by priority · DEMO DATA
        </p>
      </div>

      <div className="mt-4 h-52 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={DEMO_PRIORITY_DISTRIBUTION}
              dataKey="value"
              nameKey="name"
              cx="50%"
              cy="50%"
              innerRadius={56}
              outerRadius={80}
              paddingAngle={3}
            >
              {DEMO_PRIORITY_DISTRIBUTION.map((entry) => (
                <Cell key={entry.name} fill={entry.color} stroke="none" />
              ))}
            </Pie>
            <Tooltip
              contentStyle={{
                backgroundColor: isDark ? '#0F172A' : '#FFFFFF',
                borderColor: isDark ? '#334155' : '#E2E8F0',
                color: isDark ? '#F1F5F9' : '#0F172A',
                borderRadius: '8px',
                fontSize: '12px',
              }}
              itemStyle={{ color: isDark ? '#F1F5F9' : '#0F172A' }}
            />
          </PieChart>
        </ResponsiveContainer>
      </div>

      <div className="mt-2 divide-y divide-slate-100 dark:divide-slate-800 border-t border-slate-100 dark:border-slate-800">
        {DEMO_PRIORITY_DISTRIBUTION.map((item) => {
          const pct = Math.round((item.value / total) * 100);
          return (
            <div key={item.name} className="flex items-center justify-between py-2 text-xs">
              <div className="flex items-center gap-2">
                <span
                  className="h-2.5 w-2.5 rounded-xs shrink-0"
                  style={{ backgroundColor: item.color }}
                  aria-hidden="true"
                />
                <span className="font-medium text-slate-700 dark:text-slate-300">{item.name}</span>
              </div>
              <div className="flex items-center gap-3 tabular-nums">
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  {item.value}
                </span>
                <span className="w-9 text-right text-slate-500 dark:text-slate-400">{pct}%</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
