import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  Heart,
  Minus,
  Package,
  Plus,
  ShoppingBag,
  XCircle,
} from 'lucide-react';
import { Badge, Button, EmptyState, ErrorState, Skeleton } from '../components/ui';
import { ProductCard } from '../components/products/ProductCard';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useToast } from '../context/ToastContext';
import { useWishlist } from '../context/WishlistContext';
import { formatPaiseToINR, productService } from '../services/productService';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { cn } from '../lib/cn';

export function ProductDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();
  const { isAuthenticated } = useAuth();
  const { addItem: addToCart, isBusy: isCartBusy } = useCart();
  const { isWishlisted, toggleItem: toggleWishlist, isBusy: isWishBusy } = useWishlist();

  const [product, setProduct] = useState(null);
  const [related, setRelated] = useState([]);
  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [quantity, setQuantity] = useState(1);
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
    setQuantity(1);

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

  const redirectToLogin = () => {
    const next = encodeURIComponent(`${location.pathname}${location.search}`);
    navigate(`/login?next=${next}`);
  };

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
  const maxQty = Math.min(product.stock, 99);
  const wishlisted = isAuthenticated && isWishlisted(product.id);
  const cartBusy = isCartBusy(product.id);
  const wishBusy = isWishBusy(product.id);

  const handleAddToCart = async () => {
    if (!inStock) return;
    if (!isAuthenticated) {
      toast.info('Sign in required', 'Sign in to add products to your cart.');
      redirectToLogin();
      return;
    }
    try {
      const updated = await addToCart(product.id, quantity);
      if (!updated) return;
      toast.success(
        'Added to cart',
        `${quantity} × ${product.name}`
      );
    } catch (err) {
      toast.error('Could not add to cart', err?.message || 'Please try again.');
    }
  };

  const handleToggleWishlist = async () => {
    if (!isAuthenticated) {
      toast.info('Sign in required', 'Sign in to save items to your wishlist.');
      redirectToLogin();
      return;
    }
    try {
      const outcome = await toggleWishlist(product.id);
      if (outcome?.status !== 'ok') return;
      toast.success(
        outcome.added ? 'Saved to wishlist' : 'Removed from wishlist',
        product.name
      );
    } catch (err) {
      toast.error('Wishlist update failed', err?.message || 'Please try again.');
    }
  };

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
              Inclusive of taxes · Authoritative server-verified price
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

          {/* Quantity & Live Cart / Wishlist Controls */}
          <div className="flex flex-col gap-4 pt-2">
            {inStock && (
              <div className="flex items-center gap-4">
                <span className="text-supporting font-medium text-tide-text">Quantity</span>
                <div className="inline-flex items-center rounded-md border border-tide-border bg-tide-surface">
                  <button
                    type="button"
                    aria-label="Decrease quantity"
                    disabled={quantity <= 1 || cartBusy}
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    className="h-10 w-10 inline-flex items-center justify-center text-tide-secondary hover:bg-tide-bg disabled:opacity-40 transition-colors"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <span className="w-12 text-center text-supporting font-semibold text-tide-text select-none">
                    {quantity}
                  </span>
                  <button
                    type="button"
                    aria-label="Increase quantity"
                    disabled={quantity >= maxQty || cartBusy}
                    onClick={() => setQuantity((q) => Math.min(maxQty, q + 1))}
                    className="h-10 w-10 inline-flex items-center justify-center text-tide-secondary hover:bg-tide-bg disabled:opacity-40 transition-colors"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-3">
              <Button
                variant="primary"
                size="lg"
                className="flex-1"
                disabled={!inStock}
                loading={cartBusy}
                leftIcon={!cartBusy ? <ShoppingBag className="h-4 w-4" /> : undefined}
                onClick={handleAddToCart}
              >
                {inStock ? 'Add to Cart' : 'Out of Stock'}
              </Button>
              <Button
                variant="outline"
                size="lg"
                loading={wishBusy}
                aria-pressed={wishlisted}
                leftIcon={
                  !wishBusy ? (
                    <Heart
                      className={cn(
                        'h-4 w-4 transition-transform duration-200',
                        wishlisted && 'fill-tide-accent text-tide-accent scale-110'
                      )}
                    />
                  ) : undefined
                }
                onClick={handleToggleWishlist}
              >
                {wishlisted ? 'Saved' : 'Save'}
              </Button>
            </div>
          </div>

          {product.owner?.name && (
            <p className="text-caption text-tide-muted pt-2">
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
