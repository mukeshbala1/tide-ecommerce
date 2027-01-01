import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  Heart,
  Package,
  ShoppingBag,
  XCircle,
} from 'lucide-react';
import { Badge, Button, Card, EmptyState, ErrorState, ProductCardSkeleton, Skeleton } from '../components/ui';
import { ProductCard } from '../components/products/ProductCard';
import { formatPaiseToINR, productService } from '../services/productService';
import { useToast } from '../context/ToastContext';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

export function ProductDetailPage() {
  const { id } = useParams();
  const toast = useToast();

  const [product, setProduct] = useState(null);
  const [related, setRelated] = useState([]);
  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState('');

  useDocumentTitle(product?.name || 'Product Details');

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setNotFound(false);
    setError('');
    setActiveImageIdx(0);

    productService
      .getById(id, { signal: controller.signal })
      .then((data) => {
        const loaded = data.product;
        setProduct(loaded);
        if (loaded?.category) {
          productService
            .listPublic({ category: loaded.category, limit: 5 }, { signal: controller.signal })
            .then((relData) => {
              const filtered = (relData.products || [])
                .filter((p) => p.id !== loaded.id)
                .slice(0, 4);
              setRelated(filtered);
            })
            .catch(() => {});
        }
      })
      .catch((err) => {
        if (err?.code === 'ABORTED') return;
        if (err?.status === 404 || err?.status === 400) {
          setNotFound(true);
        } else {
          setError(err?.message || 'Unable to load product details.');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [id]);

  if (loading) {
    return (
      <div className="tide-container py-8 lg:py-12">
        <Skeleton className="h-5 w-32 mb-8" />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12">
          <Skeleton className="w-full aspect-square rounded-xl" />
          <div className="flex flex-col gap-4">
            <Skeleton className="h-6 w-28" />
            <Skeleton className="h-10 w-3/4" />
            <Skeleton className="h-8 w-40" />
            <Skeleton className="h-32 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        </div>
      </div>
    );
  }

  if (notFound) {
    return (
      <div className="tide-container py-16">
        <EmptyState
          icon={<Package className="h-6 w-6" />}
          title="Product not found"
          description="This product may have been removed, is inactive, or the link is invalid."
          action={
            <Link to="/products">
              <Button variant="primary">Back to Products</Button>
            </Link>
          }
        />
      </div>
    );
  }

  if (error || !product) {
    return (
      <div className="tide-container py-16">
        <ErrorState
          title="Could not load product"
          message={error || 'Unexpected error.'}
          onRetry={() => window.location.reload()}
        />
      </div>
    );
  }

  const images = product.images || [];
  const activeImage = images[activeImageIdx] || images[0];
  const inStock = product.stock > 0;

  return (
    <div className="tide-container py-8 lg:py-12">
      <Link
        to="/products"
        className="inline-flex items-center gap-2 text-supporting font-medium text-tide-muted hover:text-tide-secondary transition-colors mb-8"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Products
      </Link>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12 items-start">
        {/* Image Gallery */}
        <div className="flex flex-col gap-4">
          <div className="aspect-square rounded-xl bg-tide-surface border border-tide-border shadow-card overflow-hidden">
            {activeImage ? (
              <img
                key={activeImage.url}
                src={activeImage.url}
                alt={activeImage.alt || product.name}
                className="w-full h-full object-cover animate-tide-in"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-tide-muted">
                <Package className="h-16 w-16" aria-hidden="true" />
              </div>
            )}
          </div>

          {images.length > 1 && (
            <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
              {images.map((img, idx) => (
                <button
                  key={img.publicId || `${img.url}-${idx}`}
                  type="button"
                  onClick={() => setActiveImageIdx(idx)}
                  aria-label={`View image ${idx + 1}`}
                  className={`aspect-square rounded-md overflow-hidden border-2 transition-all ${
                    idx === activeImageIdx
                      ? 'border-tide-accent shadow-focus'
                      : 'border-tide-border hover:border-tide-secondary/50'
                  }`}
                >
                  <img
                    src={img.url}
                    alt={img.alt || `${product.name} thumbnail ${idx + 1}`}
                    loading="lazy"
                    className="w-full h-full object-cover"
                  />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Details */}
        <div className="flex flex-col gap-6">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-3">
              <Link to={`/products?category=${encodeURIComponent(product.category)}`}>
                <Badge variant="accent">{product.category}</Badge>
              </Link>
              {product.featured && <Badge variant="solid">Featured</Badge>}
            </div>

            <h1 className="font-display text-page text-tide-text">{product.name}</h1>

            <p className="font-display text-section font-bold text-tide-secondary mt-4">
              {formatPaiseToINR(product.pricePaise)}
            </p>
            <p className="text-caption text-tide-muted mt-1">
              Inclusive of taxes · Stored in verified integer paise
            </p>
          </div>

          <div className="flex items-center gap-2">
            {inStock ? (
              <span className="inline-flex items-center gap-2 text-supporting font-medium text-tide-secondary">
                <CheckCircle2 className="h-5 w-5 text-tide-accent" aria-hidden="true" />
                In stock ({product.stock} available)
              </span>
            ) : (
              <span className="inline-flex items-center gap-2 text-supporting font-medium text-tide-danger">
                <XCircle className="h-5 w-5" aria-hidden="true" />
                Currently out of stock
              </span>
            )}
          </div>

          <div className="border-t border-tide-border pt-6">
            <h2 className="font-display text-card text-tide-text mb-2">Overview</h2>
            <p className="text-body text-tide-muted whitespace-pre-line">
              {product.description}
            </p>
          </div>

          {/* Phase 5-ready commerce actions — clearly honest preview */}
          <Card className="bg-tide-bg/60 border-dashed border-tide-border-strong p-5 flex flex-col gap-3">
            <p className="text-caption font-semibold uppercase tracking-wider text-tide-secondary">
              Coming in Phase 5 — Cart &amp; Wishlist
            </p>
            <div className="flex flex-col sm:flex-row gap-3">
              <Button
                variant="primary"
                size="lg"
                className="flex-1"
                leftIcon={<ShoppingBag className="h-4 w-4" />}
                onClick={() =>
                  toast.info(
                    'Cart — Coming in Phase 5',
                    'Persistent shopping cart and quantity controls are wired in the next phase.'
                  )
                }
              >
                Add to Cart (Phase 5)
              </Button>
              <Button
                variant="outline"
                size="lg"
                leftIcon={<Heart className="h-4 w-4" />}
                onClick={() =>
                  toast.info(
                    'Wishlist — Coming in Phase 5',
                    'Save-to-wishlist persistence arrives in Phase 5.'
                  )
                }
              >
                Save
              </Button>
            </div>
          </Card>

          {product.owner?.name && (
            <p className="text-caption text-tide-muted">
              Listed by <span className="font-medium text-tide-text">{product.owner.name}</span>
            </p>
          )}
        </div>
      </div>

      {/* Related Products */}
      {related.length > 0 && (
        <section className="mt-16 lg:mt-24 pt-12 border-t border-tide-border">
          <h2 className="font-display text-section text-tide-text mb-8">
            More in {product.category}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {related.map((item) => (
              <ProductCard key={item.id} product={item} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
