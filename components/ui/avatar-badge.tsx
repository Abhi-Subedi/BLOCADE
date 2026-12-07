'use client';

import Image from 'next/image';
import avatarAbhinandan from '@/src/assets/images/avatar_abhinandan_1796660051799.jpg';
import { cn } from '@/lib/utils';

interface AvatarBadgeProps {
  name: string;
  useOwnerPhoto?: boolean;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<AvatarBadgeProps['size']>, string> = {
  xs: 'h-6 w-6 text-[10px]',
  sm: 'h-7 w-7 text-[11px]',
  md: 'h-8 w-8 text-xs',
  lg: 'h-12 w-12 text-sm',
};

export function AvatarBadge({
  name,
  useOwnerPhoto = false,
  size = 'md',
  className,
}: AvatarBadgeProps) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('') || 'U';

  const isAbhinandan = useOwnerPhoto || name.toLowerCase().startsWith('abhinandan');

  if (isAbhinandan) {
    return (
      <span
        className={cn(
          'relative inline-flex shrink-0 overflow-hidden rounded-full border border-border bg-primary-container',
          SIZE_CLASSES[size],
          className
        )}
      >
        <Image
          src={avatarAbhinandan}
          alt={name}
          fill
          sizes="48px"
          referrerPolicy="no-referrer"
          className="object-cover"
        />
      </span>
    );
  }

  return (
    <span
      aria-label={name}
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full border border-border bg-primary-container font-semibold text-on-primary-container',
        SIZE_CLASSES[size],
        className
      )}
    >
      {initials}
    </span>
  );
}
