import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Heart, Package, ShoppingBag, Trash2 } from 'lucide-react';
import { Badge, Button, EmptyState, ErrorState, ProductCardSkeleton } from '../components/ui';
import { useCart } from '../context/CartContext';
import { useToast } from '../context/ToastContext';
import { useWishlist } from '../context/WishlistContext';
import { formatPaiseToINR } from '../services/productService';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

export function WishlistPage() {
  useDocumentTitle('Wishlist');
  const { items, itemCount, loading, error, isBusy, removeItem, refreshWishlist } =
    useWishlist();
  const { addItem: addToCart, isBusy: isCartBusy } = useCart();
  const toast = useToast();

  const handleRemove = async (productId, name) => {
    try {
      const updated = await removeItem(productId);
      if (!updated) return;
      toast.info('Removed from wishlist', name || 'Item removed');
    } catch (err) {
      toast.error('Could not remove item', err?.message || 'Please try again.');
    }
  };

  const handleMoveToCart = async (item) => {
    try {
      const updated = await addToCart(item.productId, 1);
      if (!updated) return;
      toast.success('Added to cart', item.product?.name);
    } catch (err) {
      toast.error('Could not add to cart', err?.message || 'Please try again.');
    }
  };

  return (
    <div className="tide-container py-8 lg:py-12">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
        <div>
          <p className="text-caption font-semibold uppercase tracking-widest text-tide-accent-hover">
            Saved Items
          </p>
          <h1 className="font-display text-page text-tide-text mt-1">My Wishlist</h1>
          <p className="text-supporting text-tide-muted mt-1">
            {loading
              ? 'Loading your saved items...'
              : `${itemCount} saved item${itemCount === 1 ? '' : 's'}`}
          </p>
        </div>
        <Link to="/products">
          <Button variant="outline" size="sm" rightIcon={<ArrowRight className="h-4 w-4" />}>
            Continue Shopping
          </Button>
        </Link>
      </div>

      {error && (
        <ErrorState
          title="Could not load wishlist"
          message={error}
          onRetry={refreshWishlist}
          className="mb-6"
        />
      )}

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {[1, 2, 3, 4].map((n) => (
            <ProductCardSkeleton key={n} />
          ))}
        </div>
      ) : !error && items.length === 0 ? (
        <EmptyState
          icon={<Heart className="h-6 w-6" aria-hidden="true" />}
          title="Your wishlist is empty"
          description="Tap the heart icon on any product to save it here for later."
          action={
            <Link to="/products">
              <Button variant="primary">Explore Products</Button>
            </Link>
          }
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {items.map((item) => {
            const product = item.product;
            const imgUrl = product?.images?.[0]?.url;
            const busy = isBusy(item.productId);
            const cartBusy = isCartBusy(item.productId);

            return (
              <article
                key={item.productId}
                className="bg-tide-surface border border-tide-border rounded-lg overflow-hidden shadow-card flex flex-col h-full"
              >
                <div className="relative aspect-square bg-tide-bg overflow-hidden">
                  {item.available && product ? (
                    <Link to={`/products/${product.id}`} className="block w-full h-full">
                      {imgUrl ? (
                        <img
                          src={imgUrl}
                          alt={product.name}
                          loading="lazy"
                          className="w-full h-full object-cover hover:scale-105 transition-transform duration-500 ease-tide"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-tide-muted">
                          <Package className="h-10 w-10" aria-hidden="true" />
                        </div>
                      )}
                    </Link>
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-tide-muted p-4 text-center">
                      <Package className="h-10 w-10" aria-hidden="true" />
                      <span className="text-caption font-medium">
                        {item.reason === 'removed' ? 'Product removed' : 'Currently unavailable'}
                      </span>
                    </div>
                  )}

                  <div className="absolute top-3 left-3">
                    {!item.available ? (
                      <Badge variant="danger">Unavailable</Badge>
                    ) : !item.inStock ? (
                      <Badge variant="danger">Out of stock</Badge>
                    ) : (
                      <Badge variant="accent">In stock</Badge>
                    )}
                  </div>
                </div>

                <div className="p-4 flex flex-col flex-1 gap-3">
                  {product ? (
                    <>
                      <span className="text-caption uppercase tracking-wider font-medium text-tide-accent-hover">
                        {product.category}
                      </span>
                      <Link
                        to={`/products/${product.id}`}
                        className="font-display text-card text-tide-text line-clamp-2 hover:text-tide-secondary transition-colors"
                      >
                        {product.name}
                      </Link>
                      <span className="font-display text-body font-bold text-tide-secondary">
                        {formatPaiseToINR(product.pricePaise)}
                      </span>
                    </>
                  ) : (
                    <p className="text-supporting text-tide-muted">
                      This item is no longer in the catalog.
                    </p>
                  )}

                  <div className="mt-auto pt-3 border-t border-tide-border/70 flex items-center gap-2">
                    <Button
                      variant="primary"
                      size="sm"
                      className="flex-1"
                      disabled={!item.available || !item.inStock}
                      loading={cartBusy}
                      leftIcon={!cartBusy ? <ShoppingBag className="h-4 w-4" /> : undefined}
                      onClick={() => handleMoveToCart(item)}
                    >
                      Add to Cart
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      loading={busy}
                      className="text-tide-danger hover:bg-tide-danger-soft px-2.5"
                      aria-label={`Remove ${product?.name || 'item'} from wishlist`}
                      onClick={() => handleRemove(item.productId, product?.name)}
                    >
                      {!busy && <Trash2 className="h-4 w-4" />}
                    </Button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
