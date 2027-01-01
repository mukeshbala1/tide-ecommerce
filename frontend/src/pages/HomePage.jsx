import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Backpack,
  Cable,
  Headphones,
  Radio,
  ShieldCheck,
  Sparkles,
  Speaker,
  Truck,
  Watch,
} from 'lucide-react';
import { Badge, Button, ErrorState, ProductCardSkeleton } from '../components/ui';
import { ProductCard } from '../components/products/ProductCard';
import { productService } from '../services/productService';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

const CATEGORY_CARDS = [
  { name: 'Headphones', subtitle: 'Studio over-ear ANC', icon: Headphones },
  { name: 'Earbuds', subtitle: 'Compact daily audio', icon: Radio },
  { name: 'Smartwatches', subtitle: 'Minimalist wearables', icon: Watch },
  { name: 'Speakers', subtitle: 'Balanced room sound', icon: Speaker },
  { name: 'Accessories', subtitle: 'Cables & stands', icon: Cable },
  { name: 'Backpacks', subtitle: 'Weatherproof tech carry', icon: Backpack },
];

export function HomePage() {
  useDocumentTitle('Premium Audio & Lifestyle Commerce');

  const [featured, setFeatured] = useState([]);
  const [arrivals, setArrivals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchHomeCatalog = async () => {
    setLoading(true);
    setError('');
    try {
      const [featRes, newRes] = await Promise.all([
        productService.listPublic({ featured: 'true', limit: 4 }),
        productService.listPublic({ sort: 'newest', limit: 4 }),
      ]);
      setFeatured(featRes.products || []);
      setArrivals(newRes.products || []);
    } catch (err) {
      setError(err?.message || 'Unable to load products right now.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchHomeCatalog();
  }, []);

  return (
    <div className="flex flex-col">
      {/* Full-Bleed Ocean Teal Hero — architecture staged for Phase 8 interactive Three.js */}
      <section
        aria-label="Featured collection hero"
        className="relative w-full overflow-hidden bg-tide-studio text-white min-h-[70svh] sm:min-h-[76svh] lg:min-h-[82svh] flex items-center"
        data-hero-stage="phase-8-threejs-ready"
      >
        {/* Studio product photograph (replaced by live interactive R3F 3D scene in Phase 8) */}
        <div className="absolute inset-0">
          <img
            src="/hero-headphones.jpg"
            alt="TIDE flagship over-ear wireless headphones in deep ocean teal studio lighting"
            className="w-full h-full object-cover object-center lg:object-right opacity-90"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-r from-tide-studio-deep/95 via-tide-studio/75 to-tide-studio-deep/20"
          />
        </div>

        <div className="relative z-10 tide-container py-16 lg:py-24">
          <div className="max-w-2xl">
            <Badge variant="teal" className="mb-6">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              New Studio Collection
            </Badge>

            <h1 className="font-display text-hero text-white">
              Engineered for calm, focused listening.
            </h1>

            <p className="text-body text-white/80 mt-6 max-w-xl">
              Discover precision audio gear, minimalist wearables, and weatherproof
              carry essentials crafted in our signature Ocean Teal industrial palette.
            </p>

            <div className="flex flex-wrap items-center gap-3 sm:gap-4 mt-8">
              <Link to="/products">
                <Button
                  variant="accent"
                  size="lg"
                  rightIcon={<ArrowRight className="h-4 w-4" />}
                >
                  Shop Collection
                </Button>
              </Link>
              <Link to="/products?featured=true">
                <Button variant="surface-light" size="lg">
                  Explore Featured
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Categories Section */}
      <section className="tide-container py-16 lg:py-24">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <p className="text-caption font-semibold uppercase tracking-widest text-tide-accent-hover">
              Browse by Category
            </p>
            <h2 className="font-display text-section text-tide-text mt-2">
              Designed for every part of your day
            </h2>
          </div>
          <Link
            to="/products"
            className="inline-flex items-center gap-1.5 text-supporting font-semibold text-tide-secondary hover:text-tide-accent-hover transition-colors"
          >
            View all products
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {CATEGORY_CARDS.map(({ name, subtitle, icon: Icon }) => (
            <Link
              key={name}
              to={`/products?category=${encodeURIComponent(name)}`}
              className="group bg-tide-surface border border-tide-border rounded-lg p-6 shadow-card flex items-center justify-between gap-4 transition-all duration-300 ease-tide hover:-translate-y-0.5 hover:shadow-card-hover hover:border-tide-accent/60"
            >
              <div className="flex items-center gap-4">
                <div className="h-12 w-12 rounded-md bg-tide-accent-soft text-tide-secondary inline-flex items-center justify-center shrink-0 transition-colors group-hover:bg-tide-secondary group-hover:text-tide-accent">
                  <Icon className="h-6 w-6" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="font-display text-card text-tide-text">{name}</h3>
                  <p className="text-supporting text-tide-muted mt-0.5">{subtitle}</p>
                </div>
              </div>
              <ArrowRight className="h-5 w-5 text-tide-muted group-hover:text-tide-secondary group-hover:translate-x-1 transition-all shrink-0" />
            </Link>
          ))}
        </div>
      </section>

      {/* Featured Products */}
      <section className="tide-container pb-16 lg:pb-24">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <p className="text-caption font-semibold uppercase tracking-widest text-tide-accent-hover">
              Curated Selection
            </p>
            <h2 className="font-display text-section text-tide-text mt-2">
              Featured Products
            </h2>
          </div>
          <Link
            to="/products?featured=true"
            className="inline-flex items-center gap-1.5 text-supporting font-semibold text-tide-secondary hover:text-tide-accent-hover transition-colors"
          >
            See all featured
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {error && (
          <ErrorState
            title="Could not load catalog"
            message={error}
            onRetry={fetchHomeCatalog}
            className="mb-6"
          />
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {loading
            ? [1, 2, 3, 4].map((n) => <ProductCardSkeleton key={n} />)
            : featured.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
        </div>
      </section>

      {/* Subtle Value Strip */}
      <section className="w-full bg-tide-surface border-y border-tide-border">
        <div className="tide-container py-12 grid grid-cols-1 md:grid-cols-3 gap-8">
          <div className="flex items-start gap-4">
            <div className="h-11 w-11 rounded-md bg-tide-accent-soft text-tide-secondary inline-flex items-center justify-center shrink-0">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h3 className="font-display text-card text-tide-text">Verified Quality</h3>
              <p className="text-supporting text-tide-muted mt-1">
                Every product, price, and asset is validated server-side before listing.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-4">
            <div className="h-11 w-11 rounded-md bg-tide-accent-soft text-tide-secondary inline-flex items-center justify-center shrink-0">
              <Truck className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h3 className="font-display text-card text-tide-text">Pan-India Shipping</h3>
              <p className="text-supporting text-tide-muted mt-1">
                Carefully packed acoustic hardware dispatched straight from verified sellers.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-4">
            <div className="h-11 w-11 rounded-md bg-tide-accent-soft text-tide-secondary inline-flex items-center justify-center shrink-0">
              <Headphones className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h3 className="font-display text-card text-tide-text">Cohesive Craft</h3>
              <p className="text-supporting text-tide-muted mt-1">
                Consistent industrial design across audio, wearables, and carry essentials.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* New Arrivals */}
      <section className="tide-container pt-16 lg:pt-24">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <p className="text-caption font-semibold uppercase tracking-widest text-tide-accent-hover">
              Just Landed
            </p>
            <h2 className="font-display text-section text-tide-text mt-2">
              New Arrivals
            </h2>
          </div>
          <Link
            to="/products?sort=newest"
            className="inline-flex items-center gap-1.5 text-supporting font-semibold text-tide-secondary hover:text-tide-accent-hover transition-colors"
          >
            Browse latest
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {loading
            ? [1, 2, 3, 4].map((n) => <ProductCardSkeleton key={n} />)
            : arrivals.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
        </div>
      </section>
    </div>
  );
}
