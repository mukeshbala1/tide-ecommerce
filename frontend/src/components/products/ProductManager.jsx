import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Search } from 'lucide-react';
import {
  Button,
  Card,
  ErrorState,
  Input,
  Modal,
  Select,
  ToastViewport,
} from '../ui';
import { PRODUCT_CATEGORIES, productService } from '../../services/productService';
import { useDebounce } from '../../hooks/useDebounce';
import { DeleteProductModal } from './DeleteProductModal';
import { ProductForm } from './ProductForm';
import { ProductTable } from './ProductTable';

const CATEGORY_FILTER_OPTIONS = [
  { value: '', label: 'All Categories' },
  ...PRODUCT_CATEGORIES.map((c) => ({ value: c, label: c })),
];

const STATUS_FILTER_OPTIONS = [
  { value: 'true', label: 'All (Active & Inactive)' },
  { value: 'false', label: 'Active Only' },
];

/**
 * Reusable live-API product management workspace for Admin and Sales Person dashboards.
 */
export function ProductManager({ userRole = 'sales', token, hideHeader = false }) {
  const [products, setProducts] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 10, total: 0, totalPages: 1 });
  const [searchInput, setSearchInput] = useState('');
  const debouncedQuery = useDebounce(searchInput, 300);
  const [categoryFilter, setCategoryFilter] = useState('');
  const [includeInactive, setIncludeInactive] = useState('true');
  const [page, setPage] = useState(1);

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
      const params = {
        page,
        limit: 10,
        includeInactive,
      };
      if (debouncedQuery) params.q = debouncedQuery;
      if (categoryFilter) params.category = categoryFilter;

      const data = await productService.listMine(params, { token });
      setProducts(data.products || []);
      setPagination(
        data.pagination || {
          page: 1,
          limit: 10,
          total: (data.products || []).length,
          totalPages: 1,
        }
      );
    } catch (err) {
      setError(err?.message || 'Failed to load products.');
    } finally {
      setLoading(false);
    }
  }, [token, page, debouncedQuery, categoryFilter, includeInactive]);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  useEffect(() => {
    setPage(1);
  }, [debouncedQuery, categoryFilter, includeInactive]);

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
      pushToast('success', 'Product deactivated', `${product.name} was hidden from the catalog.`);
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
      {!hideHeader ? (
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
      ) : (
        <div className="flex justify-end">
          <Button
            variant="primary"
            leftIcon={<Plus className="h-4 w-4" />}
            onClick={openCreate}
          >
            Add Product
          </Button>
        </div>
      )}

      {/* Search & Filters */}
      <Card className="p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
        <Input
          label="Search products"
          placeholder="Search by name or category..."
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          leftIcon={<Search className="h-4 w-4" />}
        />
        <Select
          label="Category"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          options={CATEGORY_FILTER_OPTIONS}
        />
        <Select
          label="Visibility"
          value={includeInactive}
          onChange={(e) => setIncludeInactive(e.target.value)}
          options={STATUS_FILTER_OPTIONS}
        />
      </Card>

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

      {pagination.totalPages > 1 && (
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <p className="text-caption text-tide-muted">
            Page {pagination.page} of {pagination.totalPages} ({pagination.total} products)
          </p>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={pagination.page <= 1 || loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={pagination.page >= pagination.totalPages || loading}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      )}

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
