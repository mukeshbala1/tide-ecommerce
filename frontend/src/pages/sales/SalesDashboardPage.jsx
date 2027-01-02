import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Boxes,
  IndianRupee,
  Package,
  RefreshCw,
  ShoppingBag,
  TrendingUp,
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

export function SalesDashboardPage() {
  useDocumentTitle('Sales Dashboard');
  const { token } = useAuth();
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadStats = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await dashboardService.getSalesStats({ token });
      setStats(data);
    } catch (err) {
      setError(err?.message || 'Unable to load your sales analytics.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  return (
    <DashboardLayout
      mode="sales"
      title="Sales Overview"
      subtitle="Metrics strictly scoped to your owned products and verified paid order lines."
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
          title="Could not load sales metrics"
          message={error}
          onRetry={loadStats}
        />
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          accent
          loading={loading}
          label="My Verified Revenue"
          value={stats ? formatPaiseToINR(stats.sales.verifiedPaidRevenuePaise) : '—'}
          subtext={
            stats
              ? stats.sales.reconciliationHoldRevenuePaise > 0
                ? `${formatPaiseToINR(stats.sales.reconciliationHoldRevenuePaise)} held for reconciliation`
                : 'Owned product lines only'
              : ''
          }
          icon={IndianRupee}
        />
        <StatCard
          loading={loading}
          label="Units Sold"
          value={stats ? stats.sales.unitsSold : '—'}
          subtext={stats ? `Across ${stats.orders.paid} verified paid order(s)` : ''}
          icon={TrendingUp}
        />
        <StatCard
          loading={loading}
          label="Owned Products"
          value={stats ? stats.products.total : '—'}
          subtext={
            stats
              ? `${stats.products.active} active · ${stats.products.lowStock} low stock`
              : ''
          }
          icon={Package}
        />
        <StatCard
          loading={loading}
          label="Available Stock"
          value={stats ? stats.products.totalStock : '—'}
          subtext={stats ? `${stats.products.outOfStock} out-of-stock listing(s)` : ''}
          icon={Boxes}
        />
      </div>

      <RevenueTrendChart
        loading={loading}
        data={stats?.revenueTrend || []}
        title="My Sales Trend (Last 30 Days)"
        subtitle="Attributed solely from your owned line items in verified paid orders."
        metricLabel="unit(s)"
        metricKey="units"
      />

      <Card className="p-6 flex flex-col gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-card text-tide-text">Recent Relevant Orders</h3>
            <p className="text-caption text-tide-muted mt-0.5">
              Mixed-seller orders display only your products and subtotal.
            </p>
          </div>
          <Link to="/sales/orders">
            <Button variant="ghost" size="sm" rightIcon={<ArrowRight className="h-4 w-4" />}>
              View All Orders
            </Button>
          </Link>
        </div>

        {!loading && (!stats?.recentOrders || stats.recentOrders.length === 0) ? (
          <EmptyState
            icon={<ShoppingBag className="h-6 w-6" />}
            title="No relevant orders yet"
            description="Orders containing your products will appear here once customers check out."
          />
        ) : (
          <Table>
            <TableHead>
              <TableRow>
                <TableHeader>Order</TableHeader>
                <TableHeader>My Items</TableHeader>
                <TableHeader>My Subtotal</TableHeader>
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
                  <TableCell className="text-supporting text-tide-text">
                    {order.sellerUnits} unit{order.sellerUnits === 1 ? '' : 's'}
                  </TableCell>
                  <TableCell className="font-semibold text-tide-text tabular-nums whitespace-nowrap">
                    {formatPaiseToINR(order.sellerSubtotalPaise)}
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

      <Card className="p-6 flex flex-col gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-card text-tide-text">Low-Stock Alerts</h3>
            <p className="text-caption text-tide-muted mt-0.5">
              Your active listings with {stats?.lowStockThreshold ?? 10} or fewer units left.
            </p>
          </div>
          <Link to="/sales/products">
            <Button variant="ghost" size="sm" rightIcon={<ArrowRight className="h-4 w-4" />}>
              Manage My Products
            </Button>
          </Link>
        </div>

        {!loading && (!stats?.lowStockProducts || stats.lowStockProducts.length === 0) ? (
          <div className="p-4 rounded-md bg-tide-bg border border-tide-border text-supporting text-tide-muted">
            All of your active products have healthy stock levels right now.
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
                  <Badge variant={prod.stock === 0 ? 'danger' : 'accent'} className="mt-1">
                    {prod.stock === 0 ? 'Out of stock' : `${prod.stock} left`}
                  </Badge>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </DashboardLayout>
  );
}
