import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  ChevronLeft,
  ChevronRight,
  PackageSearch,
  RotateCcw,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  Input,
  ProductCardSkeleton,
  Select,
} from '../components/ui';
import { ProductCard } from '../components/products/ProductCard';
import { PRODUCT_CATEGORIES, productService } from '../services/productService';
import { useDebounce } from '../hooks/useDebounce';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

const SORT_OPTIONS = [
  { value: 'newest', label: 'Latest products' },
  { value: 'price_asc', label: 'Price: Low to High' },
  { value: 'price_desc', label: 'Price: High to Low' },
  { value: 'name_asc', label: 'Name: A to Z' },
  { value: 'name_desc', label: 'Name: Z to A' },
];

const PAGE_SIZE = 12;

export function ProductsPage() {
  useDocumentTitle('Products');
  const [searchParams, setSearchParams] = useSearchParams();

  const urlQ = searchParams.get('q') || '';
  const urlCategory = searchParams.get('category') || '';
  const urlMinPrice = searchParams.get('minPrice') || '';
  const urlMaxPrice = searchParams.get('maxPrice') || '';
  const urlInStock = searchParams.get('inStock') === 'true';
  const urlFeatured = searchParams.get('featured') === 'true';
  const urlSort = searchParams.get('sort') || 'newest';
  const urlPage = Math.max(1, Number.parseInt(searchParams.get('page') || '1', 10) || 1);

  const [searchInput, setSearchInput] = useState(urlQ);
  const [minPriceInput, setMinPriceInput] = useState(urlMinPrice);
  const [maxPriceInput, setMaxPriceInput] = useState(urlMaxPrice);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const debouncedSearch = useDebounce(searchInput, 320);
  const debouncedMin = useDebounce(minPriceInput, 350);
  const debouncedMax = useDebounce(maxPriceInput, 350);

  const [products, setProducts] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: PAGE_SIZE, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retryToken, setRetryToken] = useState(0);

  // Sync URL -> local controlled text inputs when navigating via Navbar/Footer
  useEffect(() => {
    setSearchInput(urlQ);
  }, [urlQ]);

  useEffect(() => {
    setMinPriceInput(urlMinPrice);
  }, [urlMinPrice]);

  useEffect(() => {
    setMaxPriceInput(urlMaxPrice);
  }, [urlMaxPrice]);

  const updateParams = (patch, resetPage = true) => {
    const next = new URLSearchParams(searchParams);
    Object.entries(patch).forEach(([key, val]) => {
      if (val === '' || val === false || val === undefined || val === null) {
        next.delete(key);
      } else {
        next.set(key, String(val));
      }
    });
    if (resetPage) next.delete('page');
    setSearchParams(next, { replace: true });
  };

  // Push debounced inputs into URL query string
  useEffect(() => {
    if (debouncedSearch !== urlQ) {
      updateParams({ q: debouncedSearch.trim() });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedSearch]);

  useEffect(() => {
    if (debouncedMin !== urlMinPrice) {
      updateParams({ minPrice: debouncedMin.trim() });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedMin]);

  useEffect(() => {
    if (debouncedMax !== urlMaxPrice) {
      updateParams({ maxPrice: debouncedMax.trim() });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedMax]);

  const priceRangeError = useMemo(() => {
    if (urlMinPrice !== '' && urlMaxPrice !== '') {
      const min = Number(urlMinPrice);
      const max = Number(urlMaxPrice);
      if (Number.isFinite(min) && Number.isFinite(max) && min > max) {
        return 'Minimum price cannot exceed maximum price.';
      }
    }
    return '';
  }, [urlMinPrice, urlMaxPrice]);

  // Fetch products strictly from backend with AbortController to avoid stale race conditions
  useEffect(() => {
    if (priceRangeError) {
      setProducts([]);
      setLoading(false);
      setError(priceRangeError);
      return undefined;
    }

    const controller = new AbortController();
    setLoading(true);
    setError('');

    productService
      .listPublic(
        {
          q: urlQ || undefined,
          category: urlCategory || undefined,
          minPrice: urlMinPrice || undefined,
          maxPrice: urlMaxPrice || undefined,
          inStock: urlInStock ? 'true' : undefined,
          featured: urlFeatured ? 'true' : undefined,
          sort: urlSort,
          page: urlPage,
          limit: PAGE_SIZE,
        },
        { signal: controller.signal }
      )
      .then((data) => {
        setProducts(data.products || []);
        setPagination(
          data.pagination || {
            page: urlPage,
            limit: PAGE_SIZE,
            total: 0,
            totalPages: 1,
          }
        );
      })
      .catch((err) => {
        if (err?.code === 'ABORTED') return;
        setError(err?.message || 'Failed to load products.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [
    urlQ,
    urlCategory,
    urlMinPrice,
    urlMaxPrice,
    urlInStock,
    urlFeatured,
    urlSort,
    urlPage,
    priceRangeError,
    retryToken,
  ]);

  const hasActiveFilters = Boolean(
    urlQ || urlCategory || urlMinPrice || urlMaxPrice || urlInStock || urlFeatured || urlSort !== 'newest'
  );

  const clearFilters = () => {
    setSearchInput('');
    setMinPriceInput('');
    setMaxPriceInput('');
    setSearchParams({}, { replace: true });
  };

  const FiltersPanel = (
    <Card className="flex flex-col gap-6">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-display text-card text-tide-text">Filters</h2>
        {hasActiveFilters && (
          <button
            type="button"
            onClick={clearFilters}
            className="inline-flex items-center gap-1 text-caption font-semibold text-tide-accent-hover hover:text-tide-secondary transition-colors"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Clear all
          </button>
        )}
      </div>

      <Select
        label="Category"
        value={urlCategory}
        onChange={(e) => updateParams({ category: e.target.value })}
        placeholder="All categories"
        options={PRODUCT_CATEGORIES.map((c) => ({ value: c, label: c }))}
      />

      <div className="flex flex-col gap-2">
        <span className="text-supporting font-medium text-tide-text">Price Range (₹)</span>
        <div className="grid grid-cols-2 gap-2">
          <Input
            type="number"
            min="0"
            placeholder="Min"
            aria-label="Minimum price in rupees"
            value={minPriceInput}
            onChange={(e) => setMinPriceInput(e.target.value)}
          />
          <Input
            type="number"
            min="0"
            placeholder="Max"
            aria-label="Maximum price in rupees"
            value={maxPriceInput}
            onChange={(e) => setMaxPriceInput(e.target.value)}
          />
        </div>
        {priceRangeError && (
          <p className="text-caption text-tide-danger font-medium">{priceRangeError}</p>
        )}
      </div>

      <div className="flex flex-col gap-3 border-t border-tide-border pt-4">
        <label className="inline-flex items-center gap-3 cursor-pointer select-none text-supporting text-tide-text">
          <input
            type="checkbox"
            checked={urlInStock}
            onChange={(e) => updateParams({ inStock: e.target.checked })}
            className="h-4 w-4 rounded border-tide-border-strong accent-tide-secondary"
          />
          In stock only
        </label>
        <label className="inline-flex items-center gap-3 cursor-pointer select-none text-supporting text-tide-text">
          <input
            type="checkbox"
            checked={urlFeatured}
            onChange={(e) => updateParams({ featured: e.target.checked })}
            className="h-4 w-4 rounded border-tide-border-strong accent-tide-secondary"
          />
          Featured products only
        </label>
      </div>
    </Card>
  );

  return (
    <div className="tide-container py-8 lg:py-12">
      {/* Header */}
      <div className="flex flex-col gap-2 mb-8">
        <p className="text-caption font-semibold uppercase tracking-widest text-tide-accent-hover">
          TIDE Catalogue
        </p>
        <h1 className="font-display text-page text-tide-text">
          {urlCategory || 'All Products'}
        </h1>
        <p className="text-supporting text-tide-muted">
          {loading
            ? 'Loading catalog...'
            : `${pagination.total} product${pagination.total === 1 ? '' : 's'} found`}
          {urlQ ? ` for “${urlQ}”` : ''}
        </p>
      </div>

      {/* Top Toolbar */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center gap-4 mb-6">
        <div className="flex-1">
          <Input
            placeholder="Search by product name, description, or category..."
            aria-label="Search products"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            leftIcon={<Search className="h-4 w-4" />}
          />
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            className="lg:hidden"
            leftIcon={<SlidersHorizontal className="h-4 w-4" />}
            onClick={() => setMobileFiltersOpen((prev) => !prev)}
          >
            Filters
          </Button>
          <div className="flex-1 md:w-52">
            <Select
              aria-label="Sort products"
              value={urlSort}
              onChange={(e) => updateParams({ sort: e.target.value })}
              options={SORT_OPTIONS}
            />
          </div>
        </div>
      </div>

      {/* Mobile Filters Drawer */}
      {mobileFiltersOpen && <div className="lg:hidden mb-6 animate-tide-in">{FiltersPanel}</div>}

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-[280px_1fr] gap-8 items-start">
        <aside className="hidden lg:block sticky top-24">{FiltersPanel}</aside>

        <div className="flex flex-col gap-6 min-w-0">
          {error && (
            <ErrorState
              title="Unable to load products"
              message={error}
              onRetry={() => {
                if (priceRangeError) {
                  setMinPriceInput('');
                  setMaxPriceInput('');
                  updateParams({ minPrice: '', maxPrice: '' });
                } else {
                  setRetryToken((t) => t + 1);
                }
              }}
            />
          )}

          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-6">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <ProductCardSkeleton key={n} />
              ))}
            </div>
          ) : error ? null : products.length === 0 ? (
            <EmptyState
              icon={<PackageSearch className="h-6 w-6" aria-hidden="true" />}
              title="No matching products"
              description="Try broadening your search keyword, clearing price limits, or switching categories."
              action={
                hasActiveFilters && (
                  <Button variant="primary" size="sm" onClick={clearFilters}>
                    Clear Filters
                  </Button>
                )
              }
            />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-6">
              {products.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          )}

          {/* Pagination */}
          {!loading && pagination.totalPages > 1 && (
            <nav
              aria-label="Pagination"
              className="flex flex-wrap items-center justify-between gap-4 pt-6 border-t border-tide-border"
            >
              <p className="text-supporting text-tide-muted">
                Page <span className="font-semibold text-tide-text">{pagination.page}</span> of{' '}
                <span className="font-semibold text-tide-text">{pagination.totalPages}</span>
              </p>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={pagination.page <= 1}
                  leftIcon={<ChevronLeft className="h-4 w-4" />}
                  onClick={() => updateParams({ page: pagination.page - 1 }, false)}
                >
                  Previous
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={pagination.page >= pagination.totalPages}
                  rightIcon={<ChevronRight className="h-4 w-4" />}
                  onClick={() => updateParams({ page: pagination.page + 1 }, false)}
                >
                  Next
                </Button>
              </div>
            </nav>
          )}
        </div>
      </div>
    </div>
  );
}
