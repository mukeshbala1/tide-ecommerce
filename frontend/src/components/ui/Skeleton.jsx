import React from 'react';
import { cn } from '../../lib/cn';

export function Skeleton({ className }) {
  return (
    <div
      aria-hidden="true"
      className={cn('tide-skeleton animate-shimmer rounded-md', className)}
    />
  );
}

export function ProductCardSkeleton() {
  return (
    <div className="bg-tide-surface border border-tide-border rounded-lg p-4 flex flex-col gap-4">
      <Skeleton className="w-full aspect-[4/3] rounded-md" />
      <div className="flex flex-col gap-2">
        <Skeleton className="h-4 w-20" />
        <Skeleton className="h-5 w-3/4" />
        <Skeleton className="h-4 w-1/3" />
      </div>
      <Skeleton className="h-10 w-full rounded-md" />
    </div>
  );
}
