import React from 'react';
import { cn } from '../../lib/cn';

export function Table({ children, className }) {
  return (
    <div className="w-full overflow-x-auto rounded-lg border border-tide-border bg-tide-surface">
      <table className={cn('w-full border-collapse text-left', className)}>
        {children}
      </table>
    </div>
  );
}

export function TableHead({ children }) {
  return (
    <thead className="bg-tide-bg border-b border-tide-border">{children}</thead>
  );
}

export function TableBody({ children }) {
  return <tbody className="divide-y divide-tide-border">{children}</tbody>;
}

export function TableRow({ children, className }) {
  return (
    <tr
      className={cn(
        'transition-colors duration-150 hover:bg-tide-bg/55',
        className
      )}
    >
      {children}
    </tr>
  );
}

export function TableHeader({ children, className }) {
  return (
    <th
      scope="col"
      className={cn(
        'px-4 py-3 text-caption font-semibold uppercase tracking-wider text-tide-secondary whitespace-nowrap',
        className
      )}
    >
      {children}
    </th>
  );
}

export function TableCell({ children, className }) {
  return (
    <td
      className={cn(
        'px-4 py-4 text-supporting text-tide-text align-middle',
        className
      )}
    >
      {children}
    </td>
  );
}
