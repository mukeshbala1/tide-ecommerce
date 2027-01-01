import React from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';
import { cn } from '../../lib/cn';

const TOAST_STYLES = {
  success: {
    container: 'bg-tide-surface border-tide-accent/40 text-tide-text',
    icon: <CheckCircle2 className="h-5 w-5 text-tide-accent shrink-0" />,
  },
  error: {
    container: 'bg-tide-danger-soft border-tide-danger-border text-tide-danger',
    icon: <AlertCircle className="h-5 w-5 text-tide-danger shrink-0" />,
  },
  info: {
    container: 'bg-tide-surface border-tide-border-strong text-tide-secondary',
    icon: <Info className="h-5 w-5 text-tide-secondary shrink-0" />,
  },
};

export function Toast({ toast, onDismiss }) {
  if (!toast) return null;
  const style = TOAST_STYLES[toast.variant] || TOAST_STYLES.info;

  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        'pointer-events-auto flex items-start gap-3 p-4 rounded-lg border shadow-modal',
        'w-full max-w-sm animate-toast-in',
        style.container
      )}
    >
      {style.icon}
      <div className="flex-1 min-w-0">
        {toast.title && (
          <p className="text-supporting font-semibold leading-snug">{toast.title}</p>
        )}
        {toast.message && (
          <p className="text-caption opacity-85 mt-1">{toast.message}</p>
        )}
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={() => onDismiss(toast.id)}
          aria-label="Dismiss notification"
          className="text-tide-muted hover:text-tide-text p-1 rounded-sm transition-colors"
        >
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}

export function ToastViewport({ toasts = [], onDismiss }) {
  return (
    <div className="fixed bottom-6 right-6 z-50 flex flex-col gap-2 pointer-events-none max-w-[calc(100vw-32px)]">
      {toasts.map((toast) => (
        <Toast key={toast.id} toast={toast} onDismiss={onDismiss} />
      ))}
    </div>
  );
}
