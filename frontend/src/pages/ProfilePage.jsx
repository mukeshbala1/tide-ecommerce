import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LogOut, Mail, Package, ShieldCheck, ShoppingBag, User } from 'lucide-react';
import { Badge, Button, Card } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

export function ProfilePage() {
  useDocumentTitle('My Profile');
  const { user, canManageProducts, logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    toast.info('Signed out', 'Your session has been ended.');
    navigate('/');
  };

  return (
    <div className="tide-container py-12">
      <div className="max-w-2xl mx-auto flex flex-col gap-6">
        <div>
          <p className="text-caption font-semibold uppercase tracking-widest text-tide-accent-hover">
            Account
          </p>
          <h1 className="font-display text-page text-tide-text mt-1">My Profile</h1>
        </div>

        <Card className="p-6 sm:p-8 flex flex-col gap-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="h-14 w-14 rounded-full bg-tide-secondary text-white font-display font-bold text-section inline-flex items-center justify-center shrink-0">
                {(user?.name || 'U').charAt(0).toUpperCase()}
              </div>
              <div>
                <h2 className="font-display text-card text-tide-text">{user?.name}</h2>
                <p className="text-supporting text-tide-muted inline-flex items-center gap-1.5 mt-0.5">
                  <Mail className="h-4 w-4" aria-hidden="true" />
                  {user?.email}
                </p>
              </div>
            </div>
            <Badge variant="accent" className="capitalize self-start sm:self-center">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              {user?.role}
            </Badge>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-6 border-t border-tide-border">
            <div className="p-4 rounded-md bg-tide-bg">
              <p className="text-caption text-tide-muted uppercase tracking-wider">Account Status</p>
              <p className="text-supporting font-semibold text-tide-secondary mt-1">
                {user?.isActive ? 'Active' : 'Inactive'}
              </p>
            </div>
            <div className="p-4 rounded-md bg-tide-bg">
              <p className="text-caption text-tide-muted uppercase tracking-wider">Role Scope</p>
              <p className="text-supporting font-semibold text-tide-secondary mt-1 capitalize">
                {user?.role === 'admin'
                  ? 'Administrator (Full access)'
                  : user?.role === 'sales'
                  ? 'Sales Person (Owned products)'
                  : 'Customer (Storefront & orders)'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-6 border-t border-tide-border">
            <div className="flex flex-wrap gap-2">
              {canManageProducts && (
                <Link to={user?.role === 'admin' ? '/admin' : '/sales'}>
                  <Button variant="primary" leftIcon={<Package className="h-4 w-4" />}>
                    {user?.role === 'admin' ? 'Admin Dashboard' : 'Sales Dashboard'}
                  </Button>
                </Link>
              )}
              <Link to="/orders">
                <Button variant="outline" leftIcon={<ShoppingBag className="h-4 w-4" />}>
                  My Orders
                </Button>
              </Link>
              <Link to="/products">
                <Button variant="outline">
                  Browse Catalogue
                </Button>
              </Link>
            </div>
            <Button
              variant="danger"
              leftIcon={<LogOut className="h-4 w-4" />}
              onClick={handleLogout}
            >
              Sign Out
            </Button>
          </div>
        </Card>

        <p className="text-caption text-tide-muted flex items-center gap-2">
          <User className="h-4 w-4 text-tide-secondary" aria-hidden="true" />
          Profile data is fetched live from <code className="font-mono">GET /api/auth/me</code> on session restore.
        </p>
      </div>
    </div>
  );
}
