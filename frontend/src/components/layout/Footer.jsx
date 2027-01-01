import React from 'react';
import { Link } from 'react-router-dom';
import { Waves } from 'lucide-react';
import { PRODUCT_CATEGORIES } from '../../services/productService';

export function Footer() {
  return (
    <footer className="bg-tide-secondary text-white mt-16">
      <div className="tide-container py-12 lg:py-16">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
          {/* Brand Column */}
          <div className="sm:col-span-2 lg:col-span-1">
            <Link
              to="/"
              className="inline-flex items-center gap-2 font-display font-bold text-card tracking-tight text-white"
            >
              <span className="h-9 w-9 rounded-md bg-tide-accent text-tide-text inline-flex items-center justify-center">
                <Waves className="h-5 w-5" aria-hidden="true" />
              </span>
              TIDE
            </Link>
            <p className="text-supporting text-white/75 mt-4 max-w-xs">
              Thoughtfully engineered audio, wearables, and carry essentials designed
              with quiet ocean precision.
            </p>
          </div>

          {/* Categories */}
          <div>
            <h3 className="font-display text-supporting font-semibold uppercase tracking-wider text-white/90 mb-4">
              Categories
            </h3>
            <ul className="flex flex-col gap-2 text-supporting text-white/75">
              {PRODUCT_CATEGORIES.map((category) => (
                <li key={category}>
                  <Link
                    to={`/products?category=${encodeURIComponent(category)}`}
                    className="hover:text-tide-accent transition-colors"
                  >
                    {category}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Storefront */}
          <div>
            <h3 className="font-display text-supporting font-semibold uppercase tracking-wider text-white/90 mb-4">
              Explore
            </h3>
            <ul className="flex flex-col gap-2 text-supporting text-white/75">
              <li>
                <Link to="/products" className="hover:text-tide-accent transition-colors">
                  All Products
                </Link>
              </li>
              <li>
                <Link
                  to="/products?featured=true"
                  className="hover:text-tide-accent transition-colors"
                >
                  Featured Collection
                </Link>
              </li>
              <li>
                <Link
                  to="/products?sort=newest"
                  className="hover:text-tide-accent transition-colors"
                >
                  New Arrivals
                </Link>
              </li>
            </ul>
          </div>

          {/* Account */}
          <div>
            <h3 className="font-display text-supporting font-semibold uppercase tracking-wider text-white/90 mb-4">
              Account
            </h3>
            <ul className="flex flex-col gap-2 text-supporting text-white/75">
              <li>
                <Link to="/login" className="hover:text-tide-accent transition-colors">
                  Sign In
                </Link>
              </li>
              <li>
                <Link to="/register" className="hover:text-tide-accent transition-colors">
                  Create Account
                </Link>
              </li>
              <li>
                <Link to="/profile" className="hover:text-tide-accent transition-colors">
                  My Profile
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="border-t border-white/15 mt-12 pt-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-caption text-white/65">
          <p>© {new Date().getFullYear()} TIDE Commerce. All rights reserved.</p>
          <p>Ocean Teal Design System · Live MongoDB Atlas &amp; Cloudinary</p>
        </div>
      </div>
    </footer>
  );
}
