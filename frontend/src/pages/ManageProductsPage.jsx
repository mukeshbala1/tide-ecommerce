import React from 'react';
import { ProductManager } from '../components/products';
import { useAuth } from '../context/AuthContext';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

export function ManageProductsPage() {
  useDocumentTitle('Manage Products');
  const { user, token } = useAuth();

  return (
    <div className="tide-container py-8 lg:py-12">
      <ProductManager userRole={user?.role} token={token} />
    </div>
  );
}
