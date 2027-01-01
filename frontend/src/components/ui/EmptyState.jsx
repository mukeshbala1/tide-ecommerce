import React from 'react';
import { Inbox } from 'lucide-react';
import { cn } from '../../lib/cn';

export function EmptyState({ icon, title, description, action, className }) {
  return (
    <div
      className={cn(
        'bg-tide-surface border border-dashed border-tide-border-strong rounded-lg p-8 sm:p-12',
        'flex flex-col items-center justify-center text-center gap-4',
        className
      )}
    >
      <div className="h-12 w-12 rounded-full bg-tide-accent-soft text-tide-secondary inline-flex items-center justify-center">
        {icon || <Inbox className="h-6 w-6" aria-hidden="true" />}
      </div>
      <div className="max-w-md">
        <h3 className="font-display text-card text-tide-text">{title}</h3>
        {description && (
          <p className="text-supporting text-tide-muted mt-2">{description}</p>
        )}
      </div>
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
