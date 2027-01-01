import React, { useId } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '../../lib/cn';

export const Select = React.forwardRef(function Select(
  { label, error, hint, options = [], placeholder, className, containerClassName, id, children, ...props },
  ref
) {
  const generatedId = useId();
  const selectId = id || generatedId;

  return (
    <div className={cn('flex flex-col gap-2', containerClassName)}>
      {label && (
        <label htmlFor={selectId} className="text-supporting font-medium text-tide-text">
          {label}
        </label>
      )}
      <div className="relative">
        <select
          ref={ref}
          id={selectId}
          aria-invalid={error ? 'true' : 'false'}
          className={cn(
            'w-full h-11 appearance-none bg-tide-surface text-tide-text text-supporting',
            'border rounded-md pl-4 pr-10',
            'transition-all duration-200 ease-tide cursor-pointer',
            'focus:outline-none focus:border-tide-accent focus:shadow-focus',
            error
              ? 'border-tide-danger'
              : 'border-tide-border hover:border-tide-border-strong',
            className
          )}
          {...props}
        >
          {placeholder && <option value="">{placeholder}</option>}
          {options.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
          {children}
        </select>
        <ChevronDown
          className="h-4 w-4 text-tide-muted absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none"
          aria-hidden="true"
        />
      </div>
      {(error || hint) && (
        <p className={cn('text-caption', error ? 'text-tide-danger font-medium' : 'text-tide-muted')}>
          {error || hint}
        </p>
      )}
    </div>
  );
});
