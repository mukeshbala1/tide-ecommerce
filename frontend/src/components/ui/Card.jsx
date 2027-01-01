import React from 'react';
import { cn } from '../../lib/cn';

export function Card({ children, className, interactive = false, padded = true, ...props }) {
  return (
    <div
      className={cn(
        'bg-tide-surface border border-tide-border rounded-lg shadow-card',
        padded && 'p-6',
        interactive &&
          'transition-all duration-300 ease-tide hover:-translate-y-0.5 hover:shadow-card-hover hover:border-tide-border-strong',
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardHeader({ children, className }) {
  return <div className={cn('mb-4', className)}>{children}</div>;
}

export function CardTitle({ children, className, as: Component = 'h3' }) {
  return (
    <Component className={cn('font-display text-card text-tide-text', className)}>
      {children}
    </Component>
  );
}

export function CardDescription({ children, className }) {
  return (
    <p className={cn('text-supporting text-tide-muted mt-2', className)}>
      {children}
    </p>
  );
}
