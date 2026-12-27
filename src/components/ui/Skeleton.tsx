export function Skeleton({ className = '' }: { className?: string }) {
  return (
    <div
      className={`animate-pulse rounded-md bg-slate-100 dark:bg-slate-800 ${className}`}
      aria-hidden="true"
    />
  );
}
