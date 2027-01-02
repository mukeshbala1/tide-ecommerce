import React, { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  ChevronDown,
  Heart,
  LayoutDashboard,
  LayoutGrid,
  LogOut,
  Menu,
  Package,
  Search,
  ShoppingBag,
  User,
  Waves,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import { useToast } from '../../context/ToastContext';
import { useWishlist } from '../../context/WishlistContext';
import { PRODUCT_CATEGORIES } from '../../services/productService';
import { Badge, Button } from '../ui';
import { cn } from '../../lib/cn';

export function Navbar() {
  const navigate = useNavigate();
  const { user, isAuthenticated, canManageProducts, logout } = useAuth();
  const { totalQuantity } = useCart();
  const { itemCount: wishlistCount } = useWishlist();
  const toast = useToast();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [categoriesOpen, setCategoriesOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const catRef = useRef(null);
  const profileRef = useRef(null);

  useEffect(() => {
    const onOutsideClick = (event) => {
      if (catRef.current && !catRef.current.contains(event.target)) {
        setCategoriesOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(event.target)) {
        setProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutsideClick);
    return () => document.removeEventListener('mousedown', onOutsideClick);
  }, []);

  const handleSearchSubmit = (event) => {
    event.preventDefault();
    const trimmed = searchQuery.trim();
    setMobileOpen(false);
    navigate(trimmed ? `/products?q=${encodeURIComponent(trimmed)}` : '/products');
  };

  const handleLogout = () => {
    setProfileOpen(false);
    setMobileOpen(false);
    logout();
    toast.info('Signed out', 'You have been signed out safely.');
    navigate('/');
  };

  const navLinkClass = ({ isActive }) =>
    cn(
      'text-supporting font-medium transition-colors whitespace-nowrap py-1',
      isActive
        ? 'text-tide-secondary font-semibold'
        : 'text-tide-muted hover:text-tide-secondary'
    );

  return (
    <header className="sticky top-0 z-40 bg-tide-surface/95 backdrop-blur-md border-b border-tide-border">
      <div className="tide-container h-16 flex items-center justify-between gap-4">
        {/* Brand */}
        <Link
          to="/"
          onClick={() => setMobileOpen(false)}
          className="inline-flex items-center gap-2 font-display font-bold text-card tracking-tight text-tide-secondary shrink-0"
        >
          <span className="h-9 w-9 rounded-md bg-tide-secondary text-tide-accent inline-flex items-center justify-center">
            <Waves className="h-5 w-5" aria-hidden="true" />
          </span>
          TIDE
        </Link>

        {/* Desktop Nav */}
        <nav className="hidden lg:flex items-center gap-6" aria-label="Main navigation">
          <NavLink to="/" end className={navLinkClass}>
            Home
          </NavLink>
          <NavLink to="/products" className={navLinkClass}>
            Products
          </NavLink>

          {/* Categories Dropdown */}
          <div className="relative" ref={catRef}>
            <button
              type="button"
              onClick={() => setCategoriesOpen((prev) => !prev)}
              aria-expanded={categoriesOpen}
              className="inline-flex items-center gap-1 text-supporting font-medium text-tide-muted hover:text-tide-secondary transition-colors whitespace-nowrap py-1"
            >
              Categories
              <ChevronDown
                className={cn(
                  'h-4 w-4 transition-transform duration-200',
                  categoriesOpen && 'rotate-180'
                )}
                aria-hidden="true"
              />
            </button>
            {categoriesOpen && (
              <div className="absolute left-0 top-full mt-2 w-56 rounded-lg bg-tide-surface border border-tide-border shadow-modal p-2 animate-tide-in">
                <Link
                  to="/products"
                  onClick={() => setCategoriesOpen(false)}
                  className="flex items-center gap-2 px-3 py-2 rounded-md text-supporting font-medium text-tide-secondary hover:bg-tide-bg transition-colors"
                >
                  <LayoutGrid className="h-4 w-4 text-tide-accent-hover" />
                  All Categories
                </Link>
                <div className="my-1 border-t border-tide-border" />
                {PRODUCT_CATEGORIES.map((category) => (
                  <Link
                    key={category}
                    to={`/products?category=${encodeURIComponent(category)}`}
                    onClick={() => setCategoriesOpen(false)}
                    className="block px-3 py-2 rounded-md text-supporting text-tide-text hover:bg-tide-bg hover:text-tide-secondary transition-colors"
                  >
                    {category}
                  </Link>
                ))}
              </div>
            )}
          </div>

          {canManageProducts && (
            <NavLink
              to={user?.role === 'admin' ? '/admin' : '/sales'}
              className={({ isActive }) =>
                cn(
                  'inline-flex items-center gap-1.5 text-supporting font-medium px-3 py-1.5 rounded-full border transition-colors whitespace-nowrap',
                  isActive
                    ? 'bg-tide-secondary text-white border-tide-secondary'
                    : 'bg-tide-accent-soft text-tide-secondary border-tide-accent/30 hover:border-tide-secondary'
                )
              }
            >
              <LayoutDashboard className="h-4 w-4" aria-hidden="true" />
              {user?.role === 'admin' ? 'Admin Panel' : 'Sales Dashboard'}
            </NavLink>
          )}
        </nav>

        {/* Desktop Search */}
        <form
          onSubmit={handleSearchSubmit}
          className="hidden md:flex items-center flex-1 max-w-xs lg:max-w-sm"
          role="search"
        >
          <div className="relative w-full">
            <Search
              className="h-4 w-4 text-tide-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search audio, watches, bags..."
              aria-label="Search products"
              className="w-full h-10 pl-9 pr-4 rounded-full bg-tide-bg border border-tide-border text-supporting text-tide-text placeholder:text-tide-muted/80 focus:outline-none focus:border-tide-accent focus:bg-tide-surface transition-all"
            />
          </div>
        </form>

        {/* Right Controls */}
        <div className="hidden md:flex items-center gap-2 shrink-0">
          <Link
            to="/wishlist"
            aria-label={
              isAuthenticated && wishlistCount > 0
                ? `Wishlist, ${wishlistCount} saved item${wishlistCount === 1 ? '' : 's'}`
                : 'Wishlist'
            }
            className="relative h-10 w-10 rounded-md inline-flex items-center justify-center text-tide-secondary hover:bg-tide-bg transition-colors"
          >
            <Heart className="h-5 w-5" />
            {isAuthenticated && wishlistCount > 0 && (
              <span
                data-testid="navbar-wishlist-count"
                className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-tide-accent text-tide-text text-[11px] font-bold inline-flex items-center justify-center leading-none transition-transform duration-200"
              >
                {wishlistCount > 99 ? '99+' : wishlistCount}
              </span>
            )}
          </Link>
          <Link
            to="/cart"
            aria-label={
              isAuthenticated && totalQuantity > 0
                ? `Shopping cart, ${totalQuantity} item${totalQuantity === 1 ? '' : 's'}`
                : 'Shopping cart'
            }
            className="relative h-10 w-10 rounded-md inline-flex items-center justify-center text-tide-secondary hover:bg-tide-bg transition-colors"
          >
            <ShoppingBag className="h-5 w-5" />
            {isAuthenticated && totalQuantity > 0 && (
              <span
                data-testid="navbar-cart-count"
                className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-tide-secondary text-white text-[11px] font-bold inline-flex items-center justify-center leading-none transition-transform duration-200"
              >
                {totalQuantity > 99 ? '99+' : totalQuantity}
              </span>
            )}
          </Link>

          {isAuthenticated ? (
            <div className="relative ml-1" ref={profileRef}>
              <button
                type="button"
                onClick={() => setProfileOpen((prev) => !prev)}
                aria-expanded={profileOpen}
                className="inline-flex items-center gap-2 h-10 pl-2 pr-3 rounded-full border border-tide-border bg-tide-surface hover:border-tide-secondary/50 transition-colors"
              >
                <span className="h-7 w-7 rounded-full bg-tide-secondary text-white inline-flex items-center justify-center text-caption font-semibold">
                  {(user?.name || 'U').charAt(0).toUpperCase()}
                </span>
                <span className="text-supporting font-medium text-tide-text max-w-[110px] truncate hidden xl:inline">
                  {user?.name?.split(' ')[0]}
                </span>
                <ChevronDown className="h-4 w-4 text-tide-muted" />
              </button>

              {profileOpen && (
                <div className="absolute right-0 top-full mt-2 w-60 rounded-lg bg-tide-surface border border-tide-border shadow-modal p-2 animate-tide-in">
                  <div className="px-3 py-2 border-b border-tide-border mb-1">
                    <p className="text-supporting font-semibold text-tide-text truncate">
                      {user?.name}
                    </p>
                    <p className="text-caption text-tide-muted truncate">{user?.email}</p>
                    <Badge variant="accent" className="mt-2 capitalize">
                      {user?.role}
                    </Badge>
                  </div>
                  <Link
                    to="/profile"
                    onClick={() => setProfileOpen(false)}
                    className="flex items-center gap-2 px-3 py-2 rounded-md text-supporting text-tide-text hover:bg-tide-bg transition-colors"
                  >
                    <User className="h-4 w-4 text-tide-secondary" />
                    Profile
                  </Link>
                  <Link
                    to="/orders"
                    onClick={() => setProfileOpen(false)}
                    className="flex items-center gap-2 px-3 py-2 rounded-md text-supporting text-tide-text hover:bg-tide-bg transition-colors"
                  >
                    <ShoppingBag className="h-4 w-4 text-tide-secondary" />
                    My Orders
                  </Link>
                  {canManageProducts && (
                    <Link
                      to={user?.role === 'admin' ? '/admin' : '/sales'}
                      onClick={() => setProfileOpen(false)}
                      className="flex items-center gap-2 px-3 py-2 rounded-md text-supporting text-tide-text hover:bg-tide-bg transition-colors"
                    >
                      <LayoutDashboard className="h-4 w-4 text-tide-secondary" />
                      {user?.role === 'admin' ? 'Admin Dashboard' : 'Sales Dashboard'}
                    </Link>
                  )}
                  {canManageProducts && (
                    <Link
                      to={user?.role === 'admin' ? '/admin/products' : '/sales/products'}
                      onClick={() => setProfileOpen(false)}
                      className="flex items-center gap-2 px-3 py-2 rounded-md text-supporting text-tide-text hover:bg-tide-bg transition-colors"
                    >
                      <Package className="h-4 w-4 text-tide-secondary" />
                      Manage Products
                    </Link>
                  )}
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="w-full flex items-center gap-2 px-3 py-2 rounded-md text-supporting text-tide-danger hover:bg-tide-danger-soft transition-colors mt-1"
                  >
                    <LogOut className="h-4 w-4" />
                    Sign out
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-2 ml-1">
              <Link to="/login">
                <Button variant="ghost" size="sm">
                  Login
                </Button>
              </Link>
              <Link to="/register">
                <Button variant="primary" size="sm">
                  Register
                </Button>
              </Link>
            </div>
          )}
        </div>

        {/* Mobile Right Actions (quick Cart badge + Hamburger) */}
        <div className="flex md:hidden items-center gap-1 shrink-0">
          <Link
            to="/cart"
            onClick={() => setMobileOpen(false)}
            aria-label={
              isAuthenticated && totalQuantity > 0
                ? `Shopping cart, ${totalQuantity} items`
                : 'Shopping cart'
            }
            className="relative h-10 w-10 rounded-md inline-flex items-center justify-center text-tide-secondary hover:bg-tide-bg transition-colors"
          >
            <ShoppingBag className="h-5 w-5" />
            {isAuthenticated && totalQuantity > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-tide-secondary text-white text-[11px] font-bold inline-flex items-center justify-center leading-none">
                {totalQuantity > 99 ? '99+' : totalQuantity}
              </span>
            )}
          </Link>
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            className="h-10 w-10 rounded-md inline-flex items-center justify-center text-tide-secondary hover:bg-tide-bg transition-colors"
          >
            {mobileOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="md:hidden border-t border-tide-border bg-tide-surface animate-tide-in">
          <div className="tide-container py-4 flex flex-col gap-4">
            <form onSubmit={handleSearchSubmit} role="search">
              <div className="relative">
                <Search className="h-4 w-4 text-tide-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search products..."
                  aria-label="Search products"
                  className="w-full h-11 pl-10 pr-4 rounded-md bg-tide-bg border border-tide-border text-supporting text-tide-text focus:outline-none focus:border-tide-accent"
                />
              </div>
            </form>

            <div className="flex flex-col gap-1">
              <Link
                to="/"
                onClick={() => setMobileOpen(false)}
                className="px-3 py-2.5 rounded-md text-body font-medium text-tide-text hover:bg-tide-bg"
              >
                Home
              </Link>
              <Link
                to="/products"
                onClick={() => setMobileOpen(false)}
                className="px-3 py-2.5 rounded-md text-body font-medium text-tide-text hover:bg-tide-bg"
              >
                All Products
              </Link>
              {canManageProducts && (
                <Link
                  to={user?.role === 'admin' ? '/admin' : '/sales'}
                  onClick={() => setMobileOpen(false)}
                  className="px-3 py-2.5 rounded-md text-body font-medium text-tide-secondary bg-tide-accent-soft/70"
                >
                  {user?.role === 'admin' ? 'Admin Dashboard' : 'Sales Dashboard'}
                </Link>
              )}
            </div>

            <div className="border-t border-tide-border pt-3">
              <p className="px-3 text-caption font-semibold uppercase tracking-wider text-tide-muted mb-2">
                Categories
              </p>
              <div className="grid grid-cols-2 gap-2">
                {PRODUCT_CATEGORIES.map((category) => (
                  <Link
                    key={category}
                    to={`/products?category=${encodeURIComponent(category)}`}
                    onClick={() => setMobileOpen(false)}
                    className="px-3 py-2 rounded-md text-supporting text-tide-text bg-tide-bg hover:bg-tide-accent-soft/60"
                  >
                    {category}
                  </Link>
                ))}
              </div>
            </div>

            <div className="border-t border-tide-border pt-3 flex items-center gap-2">
              <Link
                to="/wishlist"
                onClick={() => setMobileOpen(false)}
                className="flex-1"
              >
                <Button
                  variant="outline"
                  size="sm"
                  className="w-full"
                  leftIcon={<Heart className="h-4 w-4" />}
                >
                  Wishlist{isAuthenticated && wishlistCount > 0 ? ` (${wishlistCount})` : ''}
                </Button>
              </Link>
              <Link
                to="/cart"
                onClick={() => setMobileOpen(false)}
                className="flex-1"
              >
                <Button
                  variant="outline"
                  size="sm"
                  className="w-full"
                  leftIcon={<ShoppingBag className="h-4 w-4" />}
                >
                  Cart{isAuthenticated && totalQuantity > 0 ? ` (${totalQuantity})` : ''}
                </Button>
              </Link>
            </div>

            <div className="border-t border-tide-border pt-3">
              {isAuthenticated ? (
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between px-1">
                    <div>
                      <p className="text-supporting font-semibold text-tide-text">{user?.name}</p>
                      <p className="text-caption text-tide-muted">{user?.email}</p>
                    </div>
                    <Badge variant="accent" className="capitalize">
                      {user?.role}
                    </Badge>
                  </div>
                  <div className="flex flex-wrap gap-2 mt-1">
                    <Link to="/orders" onClick={() => setMobileOpen(false)} className="flex-1">
                      <Button variant="outline" size="sm" className="w-full">
                        My Orders
                      </Button>
                    </Link>
                    <Link to="/profile" onClick={() => setMobileOpen(false)} className="flex-1">
                      <Button variant="outline" size="sm" className="w-full">
                        Profile
                      </Button>
                    </Link>
                    <Button variant="danger" size="sm" className="w-full" onClick={handleLogout}>
                      Sign out
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="flex gap-2">
                  <Link to="/login" onClick={() => setMobileOpen(false)} className="flex-1">
                    <Button variant="outline" className="w-full">
                      Login
                    </Button>
                  </Link>
                  <Link to="/register" onClick={() => setMobileOpen(false)} className="flex-1">
                    <Button variant="primary" className="w-full">
                      Register
                    </Button>
                  </Link>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
