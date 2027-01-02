import React from 'react';
import { DashboardLayout } from '../../components/dashboard/DashboardLayout';
import { ProductManager } from '../../components/products';
import { useAuth } from '../../context/AuthContext';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

export function AdminProductsPage() {
  useDocumentTitle('Catalog Products — Admin');
  const { user, token } = useAuth();

  return (
    <DashboardLayout
      mode="admin"
      title="Catalog Management"
      subtitle="Create, edit, feature, or deactivate products across all sellers while preserving order history."
    >
      <ProductManager userRole={user?.role} token={token} hideHeader />
    </DashboardLayout>
  );
}
