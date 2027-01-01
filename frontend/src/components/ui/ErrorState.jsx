import React from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';
import { Button } from './Button';
import { cn } from '../../lib/cn';

export function ErrorState({
  title = 'Something went wrong',
  message = 'We could not complete this request. Please try again.',
  onRetry,
  className,
}) {
  return (
    <div
      role="alert"
      className={cn(
        'bg-tide-danger-soft border border-tide-danger-border rounded-lg p-6',
        'flex flex-col sm:flex-row sm:items-center justify-between gap-4',
        className
      )}
    >
      <div className="flex items-start gap-4">
        <div className="h-10 w-10 rounded-full bg-white text-tide-danger inline-flex items-center justify-center shrink-0 border border-tide-danger-border">
          <AlertCircle className="h-5 w-5" aria-hidden="true" />
        </div>
        <div>
          <h3 className="font-display text-card text-tide-danger">{title}</h3>
          <p className="text-supporting text-tide-text/80 mt-1">{message}</p>
        </div>
      </div>
      {onRetry && (
        <Button
          variant="outline"
          size="sm"
          onClick={onRetry}
          leftIcon={<RefreshCw className="h-4 w-4" />}
        >
          Retry
        </Button>
      )}
    </div>
  );
}
