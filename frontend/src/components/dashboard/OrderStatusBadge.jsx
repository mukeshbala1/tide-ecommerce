import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { Badge } from '../ui';

const PAYMENT_VARIANT = {
  paid: 'teal',
  pending: 'neutral',
  failed: 'danger',
  refunded: 'neutral',
};

const ORDER_VARIANT = {
  pending: 'neutral',
  confirmed: 'accent',
  processing: 'solid',
  shipped: 'solid',
  delivered: 'teal',
  cancelled: 'danger',
};

export function PaymentStatusBadge({ status }) {
  return (
    <Badge variant={PAYMENT_VARIANT[status] || 'neutral'} className="capitalize">
      {status || 'unknown'}
    </Badge>
  );
}

export function OrderStatusBadge({ status }) {
  return (
    <Badge variant={ORDER_VARIANT[status] || 'neutral'} className="capitalize">
      {status || 'unknown'}
    </Badge>
  );
}

export function ReconciliationBadge() {
  return (
    <Badge variant="danger" className="gap-1 whitespace-nowrap">
      <AlertTriangle className="h-3 w-3" aria-hidden="true" />
      Reconciliation Required
    </Badge>
  );
}

export function RoleBadge({ role }) {
  const variant =
    role === 'admin' ? 'solid' : role === 'sales' ? 'accent' : 'neutral';
  return (
    <Badge variant={variant} className="capitalize">
      {role === 'sales' ? 'Sales Person' : role}
    </Badge>
  );
}
