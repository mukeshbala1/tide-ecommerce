import React, { useCallback, useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { Button, ErrorState, Modal, ToastViewport } from '../ui';
import { productService } from '../../services/productService';
import { DeleteProductModal } from './DeleteProductModal';
import { ProductForm } from './ProductForm';
import { ProductTable } from './ProductTable';

/**
 * Reusable live-API product management workspace for Admin and Sales Person dashboards.
 */
export function ProductManager({ userRole = 'sales', token }) {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [deletingProduct, setDeletingProduct] = useState(null);
  const [saving, setSaving] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [toasts, setToasts] = useState([]);

  const pushToast = useCallback((variant, title, message) => {
    const id = `${Date.now()}-${Math.random()}`;
    setToasts((prev) => [...prev.slice(-2), { id, variant, title, message }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 3600);
  }, []);

  const loadProducts = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await productService.listMine(
        { limit: 50, includeInactive: 'true' },
        { token }
      );
      setProducts(data.products || []);
    } catch (err) {
      setError(err?.message || 'Failed to load products.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  const openCreate = () => {
    setEditingProduct(null);
    setFormOpen(true);
  };

  const openEdit = (product) => {
    setEditingProduct(product);
    setFormOpen(true);
  };

  const handleSave = async (payload) => {
    setSaving(true);
    try {
      if (editingProduct) {
        await productService.update(editingProduct.id, payload, { token });
        pushToast('success', 'Product updated', `${payload.name} has been saved.`);
      } else {
        await productService.create(payload, { token });
        pushToast('success', 'Product created', `${payload.name} is now live.`);
      }
      setFormOpen(false);
      setEditingProduct(null);
      await loadProducts();
    } catch (err) {
      pushToast('error', 'Save failed', err?.message || 'Unable to save product.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (product) => {
    setRemoving(true);
    try {
      await productService.remove(product.id, { token });
      pushToast('success', 'Product removed', `${product.name} was hidden from the catalog.`);
      setDeletingProduct(null);
      await loadProducts();
    } catch (err) {
      pushToast('error', 'Delete failed', err?.message || 'Unable to delete product.');
    } finally {
      setRemoving(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-section text-tide-text">Product Management</h2>
          <p className="text-supporting text-tide-muted mt-1">
            {userRole === 'admin'
              ? 'Manage all catalog products, stock, featured status, and Cloudinary images.'
              : 'Create, update, and remove your own products.'}
          </p>
        </div>
        <Button
          variant="primary"
          leftIcon={<Plus className="h-4 w-4" />}
          onClick={openCreate}
        >
          Add Product
        </Button>
      </div>

      {error && (
        <ErrorState
          title="Could not load products"
          message={error}
          onRetry={loadProducts}
        />
      )}

      <ProductTable
        products={products}
        loading={loading}
        showOwner={userRole === 'admin'}
        onEdit={openEdit}
        onDelete={setDeletingProduct}
        onCreateFirst={openCreate}
      />

      <Modal
        open={formOpen}
        onClose={saving ? undefined : () => setFormOpen(false)}
        title={editingProduct ? 'Edit Product' : 'Add Product'}
        description="Images upload directly to Cloudinary via signed server parameters."
        size="lg"
      >
        <ProductForm
          initialProduct={editingProduct}
          userRole={userRole}
          token={token}
          submitting={saving}
          onSubmit={handleSave}
          onCancel={() => setFormOpen(false)}
        />
      </Modal>

      <DeleteProductModal
        product={deletingProduct}
        deleting={removing}
        onClose={() => setDeletingProduct(null)}
        onConfirm={handleDelete}
      />

      <ToastViewport
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((item) => item.id !== id))}
      />
    </div>
  );
}
