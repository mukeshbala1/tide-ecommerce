import React from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '../../lib/cn';

const VARIANT_STYLES = {
  primary:
    'bg-tide-secondary text-white hover:bg-tide-secondary-hover border border-transparent shadow-sm',
  accent:
    'bg-tide-accent text-tide-text font-semibold hover:bg-tide-accent-hover hover:text-white border border-transparent shadow-sm',
  outline:
    'bg-tide-surface text-tide-secondary border border-tide-border-strong hover:border-tide-secondary hover:bg-tide-accent-soft/50',
  ghost:
    'bg-transparent text-tide-secondary border border-transparent hover:bg-tide-accent-soft/70',
  danger:
    'bg-tide-danger text-white border border-transparent hover:opacity-95 shadow-sm',
  'surface-light':
    'bg-white text-tide-secondary border border-transparent hover:bg-tide-accent-soft shadow-sm',
};

const SIZE_STYLES = {
  sm: 'h-9 px-4 text-supporting gap-2 rounded-sm',
  md: 'h-11 px-6 text-supporting gap-2 rounded-md',
  lg: 'h-12 px-8 text-body gap-2 rounded-md',
  icon: 'h-11 w-11 p-0 rounded-md justify-center',
};

export const Button = React.forwardRef(function Button(
  {
    children,
    className,
    variant = 'primary',
    size = 'md',
    loading = false,
    disabled = false,
    type = 'button',
    leftIcon,
    rightIcon,
    ...props
  },
  ref
) {
  const isDisabled = disabled || loading;

  return (
    <button
      ref={ref}
      type={type}
      disabled={isDisabled}
      className={cn(
        'inline-flex items-center justify-center font-medium select-none whitespace-nowrap',
        'transition-all duration-200 ease-tide active:scale-[0.98]',
        'focus-visible:outline-none focus-visible:shadow-focus',
        'disabled:opacity-55 disabled:cursor-not-allowed disabled:active:scale-100',
        VARIANT_STYLES[variant] || VARIANT_STYLES.primary,
        SIZE_STYLES[size] || SIZE_STYLES.md,
        className
      )}
      {...props}
    >
      {loading ? (
        <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
      ) : (
        leftIcon && <span className="shrink-0 inline-flex">{leftIcon}</span>
      )}
      {children}
      {!loading && rightIcon && (
        <span className="shrink-0 inline-flex">{rightIcon}</span>
      )}
    </button>
  );
});
