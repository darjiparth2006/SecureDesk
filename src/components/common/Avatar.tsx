import { useState } from 'react';
import { getInitials } from '../../utils/formatters';

interface AvatarProps {
  name: string;
  src?: string;
  size?: 'sm' | 'md' | 'lg';
  darkSurface?: boolean;
}

export function Avatar({ name, src, size = 'md', darkSurface = false }: AvatarProps) {
  const [imgFailed, setImgFailed] = useState(false);

  const sizeClass =
    size === 'sm'
      ? 'h-8 w-8 text-xs'
      : size === 'lg'
        ? 'h-11 w-11 text-sm'
        : 'h-9 w-9 text-xs';

  const fallbackClass = darkSurface
    ? 'bg-slate-800 text-slate-100 border border-slate-700'
    : 'bg-slate-100 text-slate-700 border border-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700';

  if (src && !imgFailed) {
    return (
      <img
        src={src}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`${sizeClass} rounded-lg object-cover shrink-0 border ${
          darkSurface ? 'border-slate-700' : 'border-slate-200 dark:border-slate-700'
        }`}
      />
    );
  }

  return (
    <span
      className={`${sizeClass} ${fallbackClass} inline-flex items-center justify-center rounded-lg font-semibold shrink-0 select-none`}
      aria-label={name}
    >
      {getInitials(name)}
    </span>
  );
}
