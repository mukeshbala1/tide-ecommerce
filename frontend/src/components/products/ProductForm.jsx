import React, { useEffect, useState } from 'react';
import { Button, Input, Select } from '../ui';
import { PRODUCT_CATEGORIES, rupeesToPaise } from '../../services/productService';
import { ImageUploader } from './ImageUploader';

function buildInitialState(product) {
  if (!product) {
    return {
      name: '',
      slug: '',
      category: 'Headphones',
      priceRupees: '',
      stock: '10',
      description: '',
      featured: false,
      images: [],
    };
  }
  return {
    name: product.name || '',
    slug: product.slug || '',
    category: product.category || 'Headphones',
    priceRupees: Number.isInteger(product.pricePaise)
      ? (product.pricePaise / 100).toFixed(2)
      : '',
    stock: product.stock !== undefined ? String(product.stock) : '0',
    description: product.description || '',
    featured: Boolean(product.featured),
    images: Array.isArray(product.images) ? product.images : [],
  };
}

export function ProductForm({
  initialProduct = null,
  userRole = 'sales',
  token,
  submitting = false,
  onSubmit,
  onCancel,
}) {
  const [form, setForm] = useState(() => buildInitialState(initialProduct));
  const [errors, setErrors] = useState({});

  useEffect(() => {
    setForm(buildInitialState(initialProduct));
    setErrors({});
  }, [initialProduct]);

  const setField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (errors[key]) {
      setErrors((prev) => ({ ...prev, [key]: undefined }));
    }
  };

  const validate = () => {
    const next = {};

    if (!form.name.trim() || form.name.trim().length < 2) {
      next.name = 'Product name must be at least 2 characters.';
    }
    if (form.slug.trim() && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(form.slug.trim())) {
      next.slug = 'Use lowercase letters, numbers, and hyphens only.';
    }
    if (!form.description.trim() || form.description.trim().length < 10) {
      next.description = 'Description must be at least 10 characters.';
    }
    const pricePaise = rupeesToPaise(form.priceRupees);
    if (!Number.isInteger(pricePaise) || pricePaise < 0 || form.priceRupees === '') {
      next.priceRupees = 'Enter a valid non-negative price in INR.';
    }
    const stockNum = Number(form.stock);
    if (!Number.isInteger(stockNum) || stockNum < 0 || form.stock === '') {
      next.stock = 'Stock must be a non-negative whole number.';
    }

    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    if (!validate() || submitting) return;

    const payload = {
      name: form.name.trim(),
      description: form.description.trim(),
      category: form.category,
      pricePaise: rupeesToPaise(form.priceRupees),
      stock: Number(form.stock),
      images: form.images.map((img) => ({
        url: img.url,
        publicId: img.publicId,
        alt: img.alt || form.name.trim(),
      })),
    };

    if (form.slug.trim()) {
      payload.slug = form.slug.trim().toLowerCase();
    }
    if (userRole === 'admin') {
      payload.featured = Boolean(form.featured);
    }

    onSubmit?.(payload);
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-6" noValidate>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Input
          label="Product Name"
          placeholder="TIDE ANC-1 Studio Headphones"
          value={form.name}
          onChange={(e) => setField('name', e.target.value)}
          error={errors.name}
          disabled={submitting}
          required
        />
        <Input
          label="URL Slug (optional)"
          placeholder="auto-generated-from-name"
          value={form.slug}
          onChange={(e) => setField('slug', e.target.value.toLowerCase())}
          error={errors.slug}
          hint="Leave blank to generate automatically"
          disabled={submitting}
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Select
          label="Category"
          value={form.category}
          onChange={(e) => setField('category', e.target.value)}
          disabled={submitting}
          options={PRODUCT_CATEGORIES.map((cat) => ({ value: cat, label: cat }))}
        />
        <Input
          label="Price (INR ₹)"
          type="number"
          min="0"
          step="0.01"
          placeholder="12999.00"
          value={form.priceRupees}
          onChange={(e) => setField('priceRupees', e.target.value)}
          error={errors.priceRupees}
          hint="Stored server-side in integer paise"
          disabled={submitting}
          required
        />
        <Input
          label="Stock Quantity"
          type="number"
          min="0"
          step="1"
          placeholder="25"
          value={form.stock}
          onChange={(e) => setField('stock', e.target.value)}
          error={errors.stock}
          disabled={submitting}
          required
        />
      </div>

      <div className="flex flex-col gap-2">
        <label
          htmlFor="tide-product-description"
          className="text-supporting font-medium text-tide-text"
        >
          Description
        </label>
        <textarea
          id="tide-product-description"
          rows={4}
          value={form.description}
          onChange={(e) => setField('description', e.target.value)}
          disabled={submitting}
          placeholder="Describe acoustic profile, materials, battery life, and box contents..."
          className="w-full bg-tide-surface text-tide-text placeholder:text-tide-muted/75 border border-tide-border hover:border-tide-border-strong rounded-md p-4 text-supporting transition-all duration-200 ease-tide focus:outline-none focus:border-tide-accent focus:shadow-focus"
        />
        {errors.description && (
          <p className="text-caption font-medium text-tide-danger">{errors.description}</p>
        )}
      </div>

      {userRole === 'admin' && (
        <label className="inline-flex items-center gap-3 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={form.featured}
            onChange={(e) => setField('featured', e.target.checked)}
            disabled={submitting}
            className="h-4 w-4 rounded border-tide-border-strong accent-tide-secondary"
          />
          <span className="text-supporting text-tide-text">
            Feature this product on the storefront
          </span>
        </label>
      )}

      <ImageUploader
        images={form.images}
        onChange={(imgs) => setField('images', imgs)}
        token={token}
        disabled={submitting}
      />

      <div className="flex flex-wrap items-center justify-end gap-2 pt-4 border-t border-tide-border">
        {onCancel && (
          <Button variant="ghost" onClick={onCancel} disabled={submitting}>
            Cancel
          </Button>
        )}
        <Button type="submit" variant="primary" loading={submitting}>
          {initialProduct ? 'Save Changes' : 'Create Product'}
        </Button>
      </div>
    </form>
  );
}
