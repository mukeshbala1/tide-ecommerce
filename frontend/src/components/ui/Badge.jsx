import React from 'react';
import { cn } from '../../lib/cn';

const BADGE_VARIANTS = {
  neutral: 'bg-tide-bg text-tide-secondary border border-tide-border',
  accent: 'bg-tide-accent-soft text-tide-secondary border border-tide-accent/30',
  solid: 'bg-tide-secondary text-white border border-transparent',
  teal: 'bg-tide-accent text-tide-text border border-transparent font-semibold',
  danger: 'bg-tide-danger-soft text-tide-danger border border-tide-danger-border',
};

export function Badge({ children, variant = 'neutral', className }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-caption font-medium whitespace-nowrap',
        BADGE_VARIANTS[variant] || BADGE_VARIANTS.neutral,
        className
      )}
    >
      {children}
    </span>
  );
}
