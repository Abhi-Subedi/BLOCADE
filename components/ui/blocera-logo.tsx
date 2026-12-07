'use client';

import { cn } from '@/lib/utils';

interface BloceraLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
  className?: string;
}

export function BloceraLogo({
  size = 'md',
  showWordmark = true,
  className,
}: BloceraLogoProps) {
  const boxClass =
    size === 'sm'
      ? 'h-7 w-7 rounded-md p-1.5'
      : size === 'lg'
        ? 'h-9 w-9 rounded-lg p-2'
        : 'h-8 w-8 rounded-lg p-1.5';

  return (
    <span className={cn('inline-flex items-center gap-2.5 select-none', className)}>
      <span
        aria-hidden="true"
        className={cn(
          'grid grid-cols-2 grid-rows-2 gap-0.5 bg-brand-indigo shadow-xs shrink-0',
          boxClass
        )}
      >
        <span className="rounded-[2px] bg-white" />
        <span className="rounded-[2px] bg-white/75" />
        <span className="col-span-2 rounded-[2px] bg-white/95" />
      </span>
      {showWordmark && (
        <span className="text-[15px] font-semibold tracking-tight text-on-surface">
          Blocera
        </span>
      )}
    </span>
  );
}
