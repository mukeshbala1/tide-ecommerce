import React from 'react';
import { Package, Pencil, Trash2 } from 'lucide-react';
import {
  Badge,
  Button,
  EmptyState,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../ui';
import { formatPaiseToINR } from '../../services/productService';

export function ProductTable({
  products = [],
  loading = false,
  showOwner = false,
  onEdit,
  onDelete,
  onCreateFirst,
}) {
  if (loading) {
    return (
      <div className="bg-tide-surface border border-tide-border rounded-lg p-4 flex flex-col gap-4">
        {[1, 2, 3, 4].map((row) => (
          <div key={row} className="flex items-center gap-4">
            <Skeleton className="h-12 w-12 rounded-md shrink-0" />
            <Skeleton className="h-4 flex-1" />
            <Skeleton className="h-4 w-24 hidden sm:block" />
            <Skeleton className="h-8 w-20" />
          </div>
        ))}
      </div>
    );
  }

  if (!products.length) {
    return (
      <EmptyState
        icon={<Package className="h-6 w-6" aria-hidden="true" />}
        title="No products found"
        description="Add your first product to start managing your catalog with live Cloudinary imagery."
        action={
          onCreateFirst && (
            <Button variant="primary" size="sm" onClick={onCreateFirst}>
              Add Product
            </Button>
          )
        }
      />
    );
  }

  return (
    <Table>
      <TableHead>
        <TableRow>
          <TableHeader>Product</TableHeader>
          <TableHeader>Category</TableHeader>
          <TableHeader>Price</TableHeader>
          <TableHeader>Stock</TableHeader>
          {showOwner && <TableHeader>Seller</TableHeader>}
          <TableHeader>Status</TableHeader>
          <TableHeader className="text-right">Actions</TableHeader>
        </TableRow>
      </TableHead>
      <TableBody>
        {products.map((product) => {
          const thumb = product.images?.[0]?.url;
          return (
            <TableRow key={product.id}>
              <TableCell>
                <div className="flex items-center gap-3 min-w-[200px]">
                  {thumb ? (
                    <img
                      src={thumb}
                      alt={product.name}
                      loading="lazy"
                      className="h-12 w-12 rounded-md object-cover border border-tide-border shrink-0"
                    />
                  ) : (
                    <div className="h-12 w-12 rounded-md bg-tide-bg border border-tide-border text-tide-muted inline-flex items-center justify-center shrink-0">
                      <Package className="h-5 w-5" aria-hidden="true" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="font-medium text-tide-text truncate max-w-[240px]">
                      {product.name}
                    </p>
                    <p className="text-caption text-tide-muted font-mono truncate max-w-[240px]">
                      {product.slug}
                    </p>
                  </div>
                </div>
              </TableCell>
              <TableCell>
                <Badge variant="neutral">{product.category}</Badge>
              </TableCell>
              <TableCell className="font-medium text-tide-secondary whitespace-nowrap">
                {formatPaiseToINR(product.pricePaise)}
              </TableCell>
              <TableCell>
                <Badge variant={product.stock > 0 ? 'accent' : 'danger'}>
                  {product.stock > 0 ? `${product.stock} in stock` : 'Out of stock'}
                </Badge>
              </TableCell>
              {showOwner && (
                <TableCell className="text-tide-muted whitespace-nowrap">
                  {product.owner?.name || '—'}
                </TableCell>
              )}
              <TableCell>
                <div className="flex items-center gap-1.5 flex-wrap">
                  <Badge variant={product.isActive ? 'teal' : 'danger'}>
                    {product.isActive ? 'Active' : 'Inactive'}
                  </Badge>
                  {product.featured && <Badge variant="solid">Featured</Badge>}
                </div>
              </TableCell>
              <TableCell className="text-right">
                <div className="inline-flex items-center justify-end gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => onEdit?.(product)}
                    leftIcon={<Pencil className="h-3.5 w-3.5" />}
                  >
                    Edit
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-tide-danger hover:bg-tide-danger-soft"
                    onClick={() => onDelete?.(product)}
                    aria-label={`Delete ${product.name}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
