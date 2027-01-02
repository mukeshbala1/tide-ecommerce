import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Heart, Loader2, Package, ShoppingBag } from 'lucide-react';
import { Badge, Button } from '../ui';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import { useToast } from '../../context/ToastContext';
import { useWishlist } from '../../context/WishlistContext';
import { formatPaiseToINR } from '../../services/productService';
import { cn } from '../../lib/cn';

export function ProductCard({ product }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { isAuthenticated } = useAuth();
  const { addItem: addToCart, isBusy: isCartBusy } = useCart();
  const { isWishlisted, toggleItem: toggleWishlist, isBusy: isWishBusy } = useWishlist();
  const toast = useToast();

  const imageUrl = product?.images?.[0]?.url;
  const imageAlt = product?.images?.[0]?.alt || product?.name || 'TIDE product';
  const inStock = (product?.stock ?? 0) > 0;
  const wishlisted = isAuthenticated && isWishlisted(product.id);
  const cartLoading = isCartBusy(product.id);
  const wishLoading = isWishBusy(product.id);

  const redirectToLogin = () => {
    const next = encodeURIComponent(`${location.pathname}${location.search}`);
    navigate(`/login?next=${next}`);
  };

  const handleToggleWishlist = async (event) => {
    event.preventDefault();
    event.stopPropagation();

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

  const handleAddToCart = async (event) => {
    event.preventDefault();
    event.stopPropagation();

    if (!inStock) return;

    if (!isAuthenticated) {
      toast.info('Sign in required', 'Sign in to add products to your cart.');
      redirectToLogin();
      return;
    }

    try {
      const updated = await addToCart(product.id, 1);
      if (!updated) return;
      toast.success('Added to cart', product.name);
    } catch (err) {
      toast.error('Could not add to cart', err?.message || 'Please try again.');
    }
  };

  return (
    <article className="group bg-tide-surface border border-tide-border rounded-lg overflow-hidden shadow-card flex flex-col h-full transition-all duration-300 ease-tide hover:-translate-y-1 hover:shadow-card-hover hover:border-tide-border-strong">
      {/* Image Link */}
      <div className="relative aspect-square bg-tide-bg overflow-hidden">
        <Link
          to={`/products/${product.id}`}
          aria-label={`View ${product.name}`}
          className="block w-full h-full focus-visible:outline-none focus-visible:shadow-focus"
        >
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
        </Link>

        <div className="absolute top-3 left-3 flex flex-wrap gap-1.5 pointer-events-none">
          {product.featured && <Badge variant="solid">Featured</Badge>}
          {!inStock && <Badge variant="danger">Out of stock</Badge>}
        </div>

        {/* Live Wishlist Heart Toggle */}
        <button
          type="button"
          onClick={handleToggleWishlist}
          disabled={wishLoading}
          aria-label={
            wishlisted ? `Remove ${product.name} from wishlist` : `Save ${product.name} to wishlist`
          }
          aria-pressed={wishlisted}
          className={cn(
            'absolute top-3 right-3 h-9 w-9 rounded-full bg-tide-surface/95 border border-tide-border shadow-sm',
            'inline-flex items-center justify-center transition-all duration-200 ease-tide active:scale-90',
            'hover:border-tide-accent hover:bg-tide-surface disabled:opacity-60'
          )}
        >
          {wishLoading ? (
            <Loader2 className="h-4 w-4 animate-spin text-tide-secondary" aria-hidden="true" />
          ) : (
            <Heart
              className={cn(
                'h-4 w-4 transition-transform duration-200 ease-tide',
                wishlisted
                  ? 'fill-tide-accent text-tide-accent scale-110'
                  : 'text-tide-secondary'
              )}
              aria-hidden="true"
            />
          )}
        </button>
      </div>

      {/* Content */}
      <div className="p-4 sm:p-5 flex flex-col flex-1 gap-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-caption font-medium uppercase tracking-wider text-tide-accent-hover truncate">
            {product.category}
          </span>
          <span className="text-caption text-tide-muted shrink-0">
            {inStock ? `${product.stock} left` : 'Restocking'}
          </span>
        </div>

        <Link
          to={`/products/${product.id}`}
          className="font-display text-card text-tide-text line-clamp-2 hover:text-tide-secondary transition-colors"
        >
          {product.name}
        </Link>

        <div className="mt-auto pt-3 flex flex-col gap-3 border-t border-tide-border/70">
          <div className="flex items-center justify-between gap-2">
            <span className="font-display text-body font-bold text-tide-secondary">
              {formatPaiseToINR(product.pricePaise)}
            </span>
          </div>

          <Button
            variant={inStock ? 'primary' : 'outline'}
            size="sm"
            className="w-full"
            disabled={!inStock}
            loading={cartLoading}
            leftIcon={!cartLoading ? <ShoppingBag className="h-4 w-4" /> : undefined}
            onClick={handleAddToCart}
          >
            {inStock ? 'Add to Cart' : 'Out of Stock'}
          </Button>
        </div>
      </div>
    </article>
  );
}
