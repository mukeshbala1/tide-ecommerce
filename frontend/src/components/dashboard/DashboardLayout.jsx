import React, { useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import {
  ArrowLeft,
  LayoutDashboard,
  Menu,
  Package,
  ShoppingBag,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { RoleBadge } from './OrderStatusBadge';
import { cn } from '../../lib/cn';

const ADMIN_NAV = [
  { to: '/admin', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/admin/users', label: 'Users', icon: Users },
  { to: '/admin/products', label: 'Products', icon: Package },
  { to: '/admin/orders', label: 'Orders', icon: ShoppingBag },
];

const SALES_NAV = [
  { to: '/sales', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/sales/products', label: 'My Products', icon: Package },
  { to: '/sales/orders', label: 'Relevant Orders', icon: ShoppingBag },
];

/**
 * Shared Ocean Teal responsive dashboard shell with desktop sidebar and mobile nav drawer.
 */
export function DashboardLayout({ mode = 'admin', title, subtitle, actions, children }) {
  const { user } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const items = mode === 'admin' ? ADMIN_NAV : SALES_NAV;
  const workspaceLabel = mode === 'admin' ? 'Admin Workspace' : 'Sales Workspace';

  const linkClass = ({ isActive }) =>
    cn(
      'flex items-center gap-3 px-3 py-2.5 rounded-lg text-supporting font-medium transition-colors whitespace-nowrap',
      isActive
        ? 'bg-tide-secondary text-white shadow-sm'
        : 'text-tide-muted hover:bg-tide-bg hover:text-tide-secondary'
    );

  return (
    <div className="tide-container py-6 lg:py-8">
      <div className="grid grid-cols-1 lg:grid-cols-[248px_minmax(0,1fr)] gap-6 lg:gap-8 items-start">
        {/* Mobile Navigation Toggle */}
        <div className="lg:hidden bg-tide-surface border border-tide-border rounded-xl p-3 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="font-display font-semibold text-supporting text-tide-secondary truncate">
                {workspaceLabel}
              </span>
              <RoleBadge role={user?.role} />
            </div>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-expanded={mobileMenuOpen}
              aria-label={mobileMenuOpen ? 'Close dashboard menu' : 'Open dashboard menu'}
              className="h-9 w-9 rounded-md inline-flex items-center justify-center border border-tide-border text-tide-secondary hover:bg-tide-bg shrink-0"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {items.map(({ to, label, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                onClick={() => setMobileMenuOpen(false)}
                className={({ isActive }) =>
                  cn(
                    'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-caption font-medium border transition-colors whitespace-nowrap shrink-0',
                    isActive
                      ? 'bg-tide-secondary text-white border-tide-secondary'
                      : 'bg-tide-bg text-tide-text border-tide-border hover:border-tide-secondary/50'
                  )
                }
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                {label}
              </NavLink>
            ))}
          </div>

          {mobileMenuOpen && (
            <div className="border-t border-tide-border pt-2 flex flex-col gap-1">
              {mode === 'admin' && (
                <Link
                  to="/sales"
                  onClick={() => setMobileMenuOpen(false)}
                  className="px-3 py-2 rounded-md text-supporting text-tide-muted hover:bg-tide-bg"
                >
                  Switch to Sales View
                </Link>
              )}
              {user?.role === 'admin' && mode === 'sales' && (
                <Link
                  to="/admin"
                  onClick={() => setMobileMenuOpen(false)}
                  className="px-3 py-2 rounded-md text-supporting text-tide-muted hover:bg-tide-bg"
                >
                  Switch to Admin View
                </Link>
              )}
              <Link
                to="/products"
                onClick={() => setMobileMenuOpen(false)}
                className="inline-flex items-center gap-2 px-3 py-2 rounded-md text-supporting text-tide-secondary hover:bg-tide-bg"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Back to Storefront
              </Link>
            </div>
          )}
        </div>

        {/* Desktop Sidebar */}
        <aside
          aria-label={workspaceLabel}
          className="hidden lg:flex flex-col gap-6 bg-tide-surface border border-tide-border rounded-xl p-5 sticky top-24"
        >
          <div className="flex flex-col gap-2 pb-4 border-b border-tide-border">
            <p className="text-caption font-semibold uppercase tracking-widest text-tide-accent-hover">
              TIDE Console
            </p>
            <h2 className="font-display font-bold text-card text-tide-text">
              {workspaceLabel}
            </h2>
            <div className="flex items-center justify-between gap-2 mt-1">
              <span className="text-caption text-tide-muted truncate">
                {user?.name}
              </span>
              <RoleBadge role={user?.role} />
            </div>
          </div>

          <nav className="flex flex-col gap-1.5" aria-label={`${workspaceLabel} navigation`}>
            {items.map(({ to, label, icon: Icon, end }) => (
              <NavLink key={to} to={to} end={end} className={linkClass}>
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                {label}
              </NavLink>
            ))}
          </nav>

          <div className="pt-4 border-t border-tide-border flex flex-col gap-2">
            {mode === 'admin' && (
              <Link
                to="/sales"
                className="px-3 py-2 rounded-md text-caption font-medium text-tide-muted hover:text-tide-secondary hover:bg-tide-bg transition-colors"
              >
                Inspect Own Sales View →
              </Link>
            )}
            {user?.role === 'admin' && mode === 'sales' && (
              <Link
                to="/admin"
                className="px-3 py-2 rounded-md text-caption font-medium text-tide-muted hover:text-tide-secondary hover:bg-tide-bg transition-colors"
              >
                ← Back to Admin Console
              </Link>
            )}
            <Link
              to="/products"
              className="inline-flex items-center gap-2 px-3 py-2 rounded-md text-supporting font-medium text-tide-secondary hover:bg-tide-bg transition-colors"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to Storefront
            </Link>
          </div>
        </aside>

        {/* Main Panel */}
        <section className="min-w-0 flex flex-col gap-6">
          {(title || actions) && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                {title && (
                  <h1 className="font-display text-page text-tide-text">{title}</h1>
                )}
                {subtitle && (
                  <p className="text-supporting text-tide-muted mt-1">{subtitle}</p>
                )}
              </div>
              {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
            </div>
          )}
          {children}
        </section>
      </div>
    </div>
  );
}
