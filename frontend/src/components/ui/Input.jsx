import React, { useId } from 'react';
import { cn } from '../../lib/cn';

export const Input = React.forwardRef(function Input(
  { label, error, hint, leftIcon, rightSlot, className, containerClassName, id, ...props },
  ref
) {
  const generatedId = useId();
  const inputId = id || generatedId;
  const messageId = `${inputId}-message`;

  return (
    <div className={cn('flex flex-col gap-2', containerClassName)}>
      {label && (
        <label
          htmlFor={inputId}
          className="text-supporting font-medium text-tide-text"
        >
          {label}
        </label>
      )}
      <div className="relative flex items-center">
        {leftIcon && (
          <span
            className="absolute left-4 text-tide-muted pointer-events-none inline-flex"
            aria-hidden="true"
          >
            {leftIcon}
          </span>
        )}
        <input
          ref={ref}
          id={inputId}
          aria-invalid={error ? 'true' : 'false'}
          aria-describedby={error || hint ? messageId : undefined}
          className={cn(
            'w-full h-11 bg-tide-surface text-tide-text placeholder:text-tide-muted/75',
            'border rounded-md text-supporting px-4',
            'transition-all duration-200 ease-tide',
            'focus:outline-none focus:border-tide-accent focus:shadow-focus',
            'disabled:bg-tide-bg disabled:cursor-not-allowed disabled:opacity-70',
            error
              ? 'border-tide-danger focus:border-tide-danger focus:shadow-none'
              : 'border-tide-border hover:border-tide-border-strong',
            leftIcon && 'pl-11',
            rightSlot && 'pr-12',
            className
          )}
          {...props}
        />
        {rightSlot && (
          <span className="absolute right-3 inline-flex items-center">{rightSlot}</span>
        )}
      </div>
      {(error || hint) && (
        <p
          id={messageId}
          className={cn(
            'text-caption',
            error ? 'text-tide-danger font-medium' : 'text-tide-muted'
          )}
        >
          {error || hint}
        </p>
      )}
    </div>
  );
});
