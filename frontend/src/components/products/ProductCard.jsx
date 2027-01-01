import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Package } from 'lucide-react';
import { Badge } from '../ui';
import { formatPaiseToINR } from '../../services/productService';

export function ProductCard({ product }) {
  const imageUrl = product?.images?.[0]?.url;
  const imageAlt = product?.images?.[0]?.alt || product?.name || 'TIDE product';
  const inStock = (product?.stock ?? 0) > 0;

  return (
    <Link
      to={`/products/${product.id}`}
      className="group bg-tide-surface border border-tide-border rounded-lg overflow-hidden shadow-card flex flex-col h-full transition-all duration-300 ease-tide hover:-translate-y-1 hover:shadow-card-hover hover:border-tide-border-strong focus-visible:outline-none focus-visible:shadow-focus"
    >
      {/* Image Container */}
      <div className="relative aspect-square bg-tide-bg overflow-hidden">
        {imageUrl ? (
          <img
            src={imageUrl}
            alt={imageAlt}
            loading="lazy"
            className="w-full h-full object-cover transition-transform duration-500 ease-tide group-hover:scale-105"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-tide-muted">
            <Package className="h-10 w-10" aria-hidden="true" />
          </div>
        )}

        <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
          {product.featured && <Badge variant="solid">Featured</Badge>}
          {!inStock && <Badge variant="danger">Out of stock</Badge>}
        </div>
      </div>

      {/* Content */}
      <div className="p-4 sm:p-5 flex flex-col flex-1 gap-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-caption font-medium uppercase tracking-wider text-tide-accent-hover">
            {product.category}
          </span>
          <span className="text-caption text-tide-muted">
            {inStock ? `${product.stock} left` : 'Restocking'}
          </span>
        </div>

        <h3 className="font-display text-card text-tide-text line-clamp-2 group-hover:text-tide-secondary transition-colors">
          {product.name}
        </h3>

        <div className="mt-auto pt-3 flex items-center justify-between gap-2 border-t border-tide-border/70">
          <span className="font-display text-body font-bold text-tide-secondary">
            {formatPaiseToINR(product.pricePaise)}
          </span>
          <span className="inline-flex items-center gap-1 text-caption font-semibold text-tide-secondary group-hover:text-tide-accent-hover transition-colors">
            View
            <ArrowUpRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </span>
        </div>
      </div>
    </Link>
  );
}
