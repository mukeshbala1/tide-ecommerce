import React from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Button, Card, Skeleton } from '../ui';

export function ProtectedRoute({ children, allowedRoles }) {
  const { user, isAuthenticated, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="tide-container py-16">
        <div className="max-w-md mx-auto flex flex-col gap-4">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-32 w-full" />
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    const next = encodeURIComponent(`${location.pathname}${location.search}`);
    return <Navigate to={`/login?next=${next}`} replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user?.role)) {
    return (
      <div className="tide-container py-16">
        <Card className="max-w-lg mx-auto text-center py-12 px-6 flex flex-col items-center gap-4">
          <div className="h-12 w-12 rounded-full bg-tide-danger-soft text-tide-danger inline-flex items-center justify-center">
            <ShieldAlert className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="font-display text-section text-tide-text">Access Restricted</h1>
          <p className="text-supporting text-tide-muted">
            Your account role (<strong className="capitalize">{user?.role}</strong>) does not
            have permission to view this page. Backend authorization protects all actions.
          </p>
          <Link to="/products" className="mt-2">
            <Button variant="primary">Browse Products</Button>
          </Link>
        </Card>
      </div>
    );
  }

  return children;
}
