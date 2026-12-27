import type { ReactNode } from 'react';

export type BadgeTone = 'neutral' | 'blue' | 'green' | 'amber' | 'red';

const TONE_CLASSES: Record<BadgeTone, string> = {
  neutral: 'text-slate-700 bg-slate-100 dark:text-slate-300 dark:bg-slate-800',
  blue: 'text-blue-700 bg-blue-50 dark:text-blue-300 dark:bg-blue-950/60',
  green: 'text-emerald-700 bg-emerald-50 dark:text-emerald-300 dark:bg-emerald-950/60',
  amber: 'text-amber-800 bg-amber-50 dark:text-amber-300 dark:bg-amber-950/60',
  red: 'text-red-700 bg-red-50 dark:text-red-300 dark:bg-red-950/60',
};

export function Badge({
  tone = 'neutral',
  children,
  className = '',
}: {
  tone?: BadgeTone;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${TONE_CLASSES[tone]} ${className}`}
    >
      {children}
    </span>
  );
}
