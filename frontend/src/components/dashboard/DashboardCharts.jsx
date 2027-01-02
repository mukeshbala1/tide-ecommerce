import React, { useState } from 'react';
import { BarChart3 } from 'lucide-react';
import { Card, Skeleton } from '../ui';
import { formatPaiseToINR } from '../../services/productService';

export function StatCard({
  label,
  value,
  subtext,
  icon: Icon,
  accent = false,
  loading = false,
}) {
  if (loading) {
    return (
      <Card className="p-5 flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-9 w-9 rounded-md" />
        </div>
        <Skeleton className="h-8 w-28" />
        <Skeleton className="h-3 w-36" />
      </Card>
    );
  }

  if (accent) {
    return (
      <div className="rounded-lg border border-tide-secondary bg-tide-secondary text-white shadow-card p-5 flex flex-col gap-3 transition-transform duration-200 hover:-translate-y-0.5">
        <div className="flex items-start justify-between gap-3">
          <span className="text-caption font-semibold uppercase tracking-wider text-tide-accent-soft">
            {label}
          </span>
          {Icon && (
            <span className="h-9 w-9 rounded-md bg-white/10 text-tide-accent inline-flex items-center justify-center shrink-0">
              <Icon className="h-5 w-5" aria-hidden="true" />
            </span>
          )}
        </div>
        <div className="font-display font-bold text-section tracking-tight text-white tabular-nums">
          {value}
        </div>
        {subtext && <p className="text-caption text-white/80">{subtext}</p>}
      </div>
    );
  }

  return (
    <Card className="p-5 flex flex-col gap-3 transition-transform duration-200 hover:-translate-y-0.5">
      <div className="flex items-start justify-between gap-3">
        <span className="text-caption font-semibold uppercase tracking-wider text-tide-muted">
          {label}
        </span>
        {Icon && (
          <span className="h-9 w-9 rounded-md bg-tide-accent-soft text-tide-secondary inline-flex items-center justify-center shrink-0">
            <Icon className="h-5 w-5" aria-hidden="true" />
          </span>
        )}
      </div>
      <div className="font-display font-bold text-section tracking-tight text-tide-text tabular-nums">
        {value}
      </div>
      {subtext && <p className="text-caption text-tide-muted">{subtext}</p>}
    </Card>
  );
}

/**
 * Accessible Ocean Teal bar chart rendering strictly real database revenue entries.
 */
export function RevenueTrendChart({
  data = [],
  title = 'Verified Paid Revenue (Last 30 Days)',
  subtitle = 'Calculated strictly from signature-verified paid orders in integer paise.',
  metricLabel = 'orders',
  metricKey = 'orders',
  loading = false,
}) {
  const [activeIndex, setActiveIndex] = useState(null);

  if (loading) {
    return (
      <Card className="p-6 flex flex-col gap-4">
        <Skeleton className="h-5 w-56" />
        <Skeleton className="h-52 w-full rounded-md" />
      </Card>
    );
  }

  const maxPaise = Math.max(...data.map((d) => d.revenuePaise || 0), 1);
  const totalPaise = data.reduce((sum, d) => sum + (d.revenuePaise || 0), 0);

  return (
    <Card className="p-6 flex flex-col gap-4">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
        <div>
          <h3 className="font-display text-card text-tide-text">{title}</h3>
          <p className="text-caption text-tide-muted mt-0.5">{subtitle}</p>
        </div>
        <div className="text-left sm:text-right shrink-0">
          <p className="text-caption text-tide-muted uppercase tracking-wider">30-Day Total</p>
          <p className="font-display font-bold text-card text-tide-secondary tabular-nums">
            {formatPaiseToINR(totalPaise)}
          </p>
        </div>
      </div>

      {data.length === 0 ? (
        <div className="h-48 rounded-md bg-tide-bg border border-dashed border-tide-border flex flex-col items-center justify-center gap-2 text-center px-4">
          <BarChart3 className="h-6 w-6 text-tide-muted" aria-hidden="true" />
          <p className="text-supporting font-medium text-tide-text">
            No verified paid orders in the last 30 days
          </p>
          <p className="text-caption text-tide-muted max-w-sm">
            Real paid transactions will appear here automatically once verified.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {activeIndex !== null && data[activeIndex] && (
            <div
              role="status"
              aria-live="polite"
              className="px-3 py-2 rounded-md bg-tide-bg border border-tide-border flex flex-wrap items-center justify-between gap-2 text-caption"
            >
              <span className="font-semibold text-tide-text">
                {data[activeIndex].date}
              </span>
              <span className="text-tide-secondary font-semibold tabular-nums">
                {formatPaiseToINR(data[activeIndex].revenuePaise)} ·{' '}
                {data[activeIndex][metricKey] || 0} {metricLabel}
              </span>
            </div>
          )}

          <div className="w-full overflow-x-auto pb-1">
            <div
              className="min-w-[260px] h-52 flex items-end gap-2 sm:gap-3 pt-6 pb-2 border-b border-tide-border px-1"
              role="img"
              aria-label={`${title}: ${data.length} active day${data.length === 1 ? '' : 's'} totaling ${formatPaiseToINR(totalPaise)}`}
            >
              {data.map((row, index) => {
                const pct = Math.max(
                  Math.round(((row.revenuePaise || 0) / maxPaise) * 100),
                  8
                );
                const isSelected = activeIndex === index;
                const shortDate = row.date.slice(5); // MM-DD
                return (
                  <button
                    key={row.date}
                    type="button"
                    onMouseEnter={() => setActiveIndex(index)}
                    onFocus={() => setActiveIndex(index)}
                    onMouseLeave={() => setActiveIndex(null)}
                    onBlur={() => setActiveIndex(null)}
                    onClick={() => setActiveIndex(index)}
                    aria-label={`${row.date}: ${formatPaiseToINR(row.revenuePaise)}, ${row[metricKey] || 0} ${metricLabel}`}
                    className="flex-1 min-w-[40px] max-w-[72px] h-full flex flex-col items-center justify-end gap-2 group focus:outline-none"
                  >
                    <span className="text-[11px] font-semibold text-tide-secondary tabular-nums opacity-90">
                      {formatPaiseToINR(row.revenuePaise).replace(/\.00$/, '')}
                    </span>
                    <div className="w-full flex-1 flex items-end">
                      <span
                        style={{ height: `${pct}%` }}
                        className={
                          isSelected
                            ? 'w-full rounded-t-md bg-tide-accent transition-all duration-200 ring-2 ring-tide-secondary/30'
                            : 'w-full rounded-t-md bg-tide-secondary group-hover:bg-tide-accent transition-all duration-200'
                        }
                      />
                    </div>
                    <span className="text-[11px] text-tide-muted tabular-nums whitespace-nowrap">
                      {shortDate}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </Card>
  );
}

/**
 * Accessible horizontal breakdown chart for order fulfillment statuses.
 */
export function OrderStatusBreakdownChart({ breakdown = [], loading = false }) {
  if (loading) {
    return (
      <Card className="p-6 flex flex-col gap-4">
        <Skeleton className="h-5 w-44" />
        {[1, 2, 3, 4].map((i) => (
          <Skeleton key={i} className="h-6 w-full" />
        ))}
      </Card>
    );
  }

  const total = breakdown.reduce((sum, item) => sum + (item.count || 0), 0);

  return (
    <Card className="p-6 flex flex-col gap-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="font-display text-card text-tide-text">Order Status Breakdown</h3>
          <p className="text-caption text-tide-muted mt-0.5">
            {total} total order{total === 1 ? '' : 's'} tracked across fulfillment states.
          </p>
        </div>
      </div>

      <div className="flex flex-col gap-3">
        {breakdown.map((entry) => {
          const pct = total > 0 ? Math.round((entry.count / total) * 100) : 0;
          const barClass =
            entry.status === 'cancelled'
              ? 'bg-tide-danger'
              : entry.status === 'delivered' || entry.status === 'confirmed'
              ? 'bg-tide-accent'
              : entry.status === 'pending'
              ? 'bg-tide-muted/50'
              : 'bg-tide-secondary';

          return (
            <div key={entry.status} className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-caption">
                <span className="font-medium text-tide-text capitalize">
                  {entry.status}
                </span>
                <span className="text-tide-muted tabular-nums">
                  {entry.count} ({pct}%)
                </span>
              </div>
              <div
                className="h-2.5 w-full rounded-full bg-tide-bg border border-tide-border/70 overflow-hidden"
                role="progressbar"
                aria-valuenow={pct}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label={`${entry.status} orders: ${entry.count}`}
              >
                <div
                  className={`h-full rounded-full transition-all duration-300 ${barClass}`}
                  style={{ width: `${entry.count > 0 ? Math.max(pct, 4) : 0}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
}
