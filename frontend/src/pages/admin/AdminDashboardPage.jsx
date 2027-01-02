import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  IndianRupee,
  Package,
  RefreshCw,
  ShoppingBag,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../../components/ui';
import { DashboardLayout } from '../../components/dashboard/DashboardLayout';
import {
  OrderStatusBreakdownChart,
  RevenueTrendChart,
  StatCard,
} from '../../components/dashboard/DashboardCharts';
import {
  OrderStatusBadge,
  PaymentStatusBadge,
  ReconciliationBadge,
} from '../../components/dashboard/OrderStatusBadge';
import { useAuth } from '../../context/AuthContext';
import { dashboardService } from '../../services/dashboardService';
import { formatPaiseToINR } from '../../services/productService';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

export function AdminDashboardPage() {
  useDocumentTitle('Admin Dashboard');
  const { token } = useAuth();
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadStats = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await dashboardService.getAdminStats({ token });
      setStats(data);
    } catch (err) {
      setError(err?.message || 'Unable to load admin analytics.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  return (
    <DashboardLayout
      mode="admin"
      title="Platform Overview"
      subtitle="Live database metrics across users, catalog inventory, verified revenue, and order fulfillment."
      actions={
        <Button
          variant="outline"
          size="sm"
          leftIcon={<RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />}
          onClick={loadStats}
          disabled={loading}
        >
          Refresh
        </Button>
      }
    >
      {error && (
        <ErrorState
          title="Could not load dashboard metrics"
          message={error}
          onRetry={loadStats}
        />
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          accent
          loading={loading}
          label="Verified Paid Revenue"
          value={stats ? formatPaiseToINR(stats.revenue.verifiedPaidPaise) : '—'}
          subtext={
            stats
              ? stats.revenue.reconciliationHoldPaise > 0
                ? `${formatPaiseToINR(stats.revenue.reconciliationHoldPaise)} awaiting reconciliation`
                : `Fulfilled: ${formatPaiseToINR(stats.revenue.fulfilledPaidPaise)}`
              : ''
          }
          icon={IndianRupee}
        />
        <StatCard
          loading={loading}
          label="Total Orders"
          value={stats ? stats.orders.total : '—'}
          subtext={
            stats
              ? `${stats.orders.paid} paid · ${stats.orders.pending} pending · ${stats.orders.completed} completed`
              : ''
          }
          icon={ShoppingBag}
        />
        <StatCard
          loading={loading}
          label="Catalog Products"
          value={stats ? stats.products.total : '—'}
          subtext={
            stats
              ? `${stats.products.active} active · ${stats.products.inactive} inactive · ${stats.products.lowStock} low stock`
              : ''
          }
          icon={Package}
        />
        <StatCard
          loading={loading}
          label="Registered Users"
          value={stats ? stats.users.total : '—'}
          subtext={
            stats
              ? `${stats.users.sales} sales · ${stats.users.customers} customers · ${stats.users.admins} admin`
              : ''
          }
          icon={Users}
        />
      </div>

      {/* Reconciliation / Attention Banner */}
      {stats && stats.orders.reconciliationRequired > 0 && (
        <Card className="p-4 border-tide-danger-border bg-tide-danger-soft flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 text-tide-danger shrink-0 mt-0.5" />
            <div>
              <p className="text-supporting font-semibold text-tide-text">
                {stats.orders.reconciliationRequired} captured order
                {stats.orders.reconciliationRequired === 1 ? '' : 's'} require fulfillment reconciliation
              </p>
              <p className="text-caption text-tide-muted">
                These payments were captured at Razorpay but held back due to inventory shortfalls.
              </p>
            </div>
          </div>
          <Link to="/admin/orders?reconciliation=true">
            <Button variant="outline" size="sm">
              Review Orders
            </Button>
          </Link>
        </Card>
      )}

      {/* Secondary Quick Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard
          loading={loading}
          label="Paid Orders"
          value={stats ? stats.orders.paid : '—'}
          subtext="Signature-verified captured payments"
          icon={CheckCircle2}
        />
        <StatCard
          loading={loading}
          label="Pending Orders"
          value={stats ? stats.orders.pending : '—'}
          subtext={
            stats ? `${formatPaiseToINR(stats.revenue.pendingPaise)} awaiting payment` : ''
          }
          icon={Clock}
        />
        <StatCard
          loading={loading}
          label="Sales Persons"
          value={stats ? stats.users.sales : '—'}
          subtext="Active seller accounts managing catalog items"
          icon={UserCheck}
        />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] gap-6">
        <RevenueTrendChart
          loading={loading}
          data={stats?.revenueTrend || []}
          title="Verified Paid Revenue (Last 30 Days)"
          subtitle="Strictly excludes pending, failed, and refunded transactions."
          metricLabel="order(s)"
          metricKey="orders"
        />
        <OrderStatusBreakdownChart
          loading={loading}
          breakdown={stats?.orderStatusBreakdown || []}
        />
      </div>

      {/* Recent Orders */}
      <Card className="p-6 flex flex-col gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-card text-tide-text">Recent Orders</h3>
            <p className="text-caption text-tide-muted mt-0.5">
              Latest customer checkout records in tide-ecommerce.
            </p>
          </div>
          <Link to="/admin/orders">
            <Button variant="ghost" size="sm" rightIcon={<ArrowRight className="h-4 w-4" />}>
              View All Orders
            </Button>
          </Link>
        </div>

        {!loading && (!stats?.recentOrders || stats.recentOrders.length === 0) ? (
          <EmptyState
            icon={<ShoppingBag className="h-6 w-6" />}
            title="No orders yet"
            description="Customer orders will appear here after checkout begins."
          />
        ) : (
          <Table>
            <TableHead>
              <TableRow>
                <TableHeader>Order</TableHeader>
                <TableHeader>Customer</TableHeader>
                <TableHeader>Amount</TableHeader>
                <TableHeader>Payment</TableHeader>
                <TableHeader>Fulfillment</TableHeader>
                <TableHeader className="text-right">Date</TableHeader>
              </TableRow>
            </TableHead>
            <TableBody>
              {(stats?.recentOrders || []).map((order) => (
                <TableRow key={order.id}>
                  <TableCell>
                    <div className="flex flex-col gap-1">
                      <span className="font-mono text-caption font-semibold text-tide-secondary whitespace-nowrap">
                        {order.orderNumber}
                      </span>
                      {order.needsReconciliation && <ReconciliationBadge />}
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="min-w-[140px]">
                      <p className="font-medium text-tide-text truncate">
                        {order.customer?.name || 'Customer'}
                      </p>
                      <p className="text-caption text-tide-muted truncate">
                        {order.customer?.email || '—'}
                      </p>
                    </div>
                  </TableCell>
                  <TableCell className="font-semibold text-tide-text tabular-nums whitespace-nowrap">
                    {formatPaiseToINR(order.totalAmountPaise)}
                  </TableCell>
                  <TableCell>
                    <PaymentStatusBadge status={order.paymentStatus} />
                  </TableCell>
                  <TableCell>
                    <OrderStatusBadge status={order.orderStatus} />
                  </TableCell>
                  <TableCell className="text-right text-caption text-tide-muted whitespace-nowrap">
                    {new Date(order.createdAt).toLocaleDateString('en-IN', {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric',
                    })}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>

      {/* Low Stock Products */}
      <Card className="p-6 flex flex-col gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-card text-tide-text">Low-Stock Products</h3>
            <p className="text-caption text-tide-muted mt-0.5">
              Active items at or below {stats?.lowStockThreshold ?? 10} available units.
            </p>
          </div>
          <Link to="/admin/products">
            <Button variant="ghost" size="sm" rightIcon={<ArrowRight className="h-4 w-4" />}>
              Manage Catalog
            </Button>
          </Link>
        </div>

        {!loading && (!stats?.lowStockProducts || stats.lowStockProducts.length === 0) ? (
          <div className="p-4 rounded-md bg-tide-bg border border-tide-border text-supporting text-tide-muted">
            All active products currently have healthy stock levels (above {stats?.lowStockThreshold ?? 10} units).
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {(stats?.lowStockProducts || []).map((prod) => (
              <div
                key={prod.id}
                className="flex items-center gap-3 p-3 rounded-lg bg-tide-bg border border-tide-border"
              >
                {prod.imageUrl ? (
                  <img
                    src={prod.imageUrl}
                    alt={prod.name}
                    className="h-12 w-12 rounded-md object-cover border border-tide-border shrink-0"
                  />
                ) : (
                  <div className="h-12 w-12 rounded-md bg-tide-surface border border-tide-border inline-flex items-center justify-center shrink-0 text-tide-muted">
                    <Package className="h-5 w-5" />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-supporting font-medium text-tide-text truncate">
                    {prod.name}
                  </p>
                  <div className="flex items-center gap-2 mt-1">
                    <Badge variant={prod.stock === 0 ? 'danger' : 'accent'}>
                      {prod.stock === 0 ? 'Out of stock' : `${prod.stock} left`}
                    </Badge>
                    <span className="text-caption text-tide-muted truncate">
                      {prod.ownerName}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </DashboardLayout>
  );
}
