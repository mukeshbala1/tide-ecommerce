import React from 'react';
import { DashboardLayout } from '../../components/dashboard/DashboardLayout';
import { ProductManager } from '../../components/products';
import { useAuth } from '../../context/AuthContext';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

export function SalesProductsPage() {
  useDocumentTitle('My Products — Sales');
  const { user, token } = useAuth();

  return (
    <DashboardLayout
      mode="sales"
      title="My Products"
      subtitle="Create, update, manage stock, and upload Cloudinary images strictly for your own listings."
    >
      <ProductManager userRole={user?.role} token={token} hideHeader />
    </DashboardLayout>
  );
}
