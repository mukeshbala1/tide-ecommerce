import React, { useState } from 'react';
import {
  ArrowRight,
  Check,
  Headphones,
  Heart,
  Layers,
  Search,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Waves,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  ErrorState,
  Input,
  Modal,
  ProductCardSkeleton,
  Select,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  ToastViewport,
} from './components/ui';

const COLOR_TOKENS = [
  { name: 'Primary Background', ratio: '60%', hex: '#F0F9F8', className: 'bg-tide-bg border border-tide-border', text: 'text-tide-text' },
  { name: 'Secondary Deep Teal', ratio: '30%', hex: '#134E4A', className: 'bg-tide-secondary', text: 'text-white' },
  { name: 'Accent Ocean Teal', ratio: '10%', hex: '#14B8A6', className: 'bg-tide-accent', text: 'text-tide-text' },
  { name: 'Card Surface', ratio: 'Surface', hex: '#FFFFFF', className: 'bg-tide-surface border border-tide-border', text: 'text-tide-text' },
  { name: 'Primary Text', ratio: 'Text', hex: '#102F2C', className: 'bg-tide-text', text: 'text-white' },
  { name: 'Secondary Text', ratio: 'Muted', hex: '#526B68', className: 'bg-tide-muted', text: 'text-white' },
  { name: 'Border Token', ratio: 'Line', hex: '#D8EAE7', className: 'bg-tide-border', text: 'text-tide-text' },
];

const SPACING_STEPS = [8, 16, 24, 32, 40, 48, 64, 96];

const PHASE_ROWS = [
  { phase: 'Phase 1', scope: 'Setup, PDF Analysis, Architecture, Git & Design System', status: 'Completed' },
  { phase: 'Phase 2', scope: 'MongoDB Schemas, Express API, JWT/bcrypt Auth & RBAC', status: 'Next' },
  { phase: 'Phase 3', scope: 'Product CRUD, Ownership Enforcement & Cloudinary Uploads', status: 'Pending' },
  { phase: 'Phase 4–5', scope: 'Storefront, Search/Filters, Wishlist & Cart', status: 'Pending' },
  { phase: 'Phase 6–7', scope: 'Razorpay Verification, Orders & Role Dashboards', status: 'Pending' },
  { phase: 'Phase 8', scope: 'Interactive 3D Headphone Hero, ScrollTrigger & 6 Techniques', status: 'Pending' },
  { phase: 'Phase 9–10', scope: 'QA, Security Audit, Render/Vercel Deploy & Final Docs', status: 'Pending' },
];

export default function App() {
  const [modalOpen, setModalOpen] = useState(false);
  const [toasts, setToasts] = useState([]);
  const [category, setCategory] = useState('headphones');
  const [sampleInput, setSampleInput] = useState('');
  const [liked, setLiked] = useState(false);

  const pushToast = (variant, title, message) => {
    const id = `${Date.now()}-${Math.random()}`;
    setToasts((prev) => [...prev.slice(-2), { id, variant, title, message }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 3600);
  };

  const dismissToast = (id) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  };

  return (
    <div className="min-h-screen bg-tide-bg text-tide-text">
      {/* Minimal Phase 1 Header */}
      <header className="sticky top-0 z-30 bg-tide-surface/90 backdrop-blur-md border-b border-tide-border">
        <div className="tide-container h-16 flex items-center justify-between gap-4">
          <a href="#top" className="inline-flex items-center gap-2 font-display font-bold text-card tracking-tight text-tide-secondary">
            <span className="h-8 w-8 rounded-md bg-tide-secondary text-tide-accent inline-flex items-center justify-center">
              <Waves className="h-5 w-5" aria-hidden="true" />
            </span>
            TIDE
          </a>

          <nav className="hidden md:flex items-center gap-6 text-supporting font-medium text-tide-muted">
            <a href="#palette" className="hover:text-tide-secondary transition-colors">Palette</a>
            <a href="#typography" className="hover:text-tide-secondary transition-colors">Typography</a>
            <a href="#components" className="hover:text-tide-secondary transition-colors">Components</a>
            <a href="#roadmap" className="hover:text-tide-secondary transition-colors">Roadmap</a>
          </nav>

          <Badge variant="accent">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            Phase 1 Baseline
          </Badge>
        </div>
      </header>

      <main id="top">
        {/* Ocean Teal Intro Hero (Full-Bleed 3D Hero lands in Phase 8) */}
        <section className="w-full bg-tide-secondary text-white">
          <div className="tide-container py-16 lg:py-24">
            <div className="max-w-3xl">
              <Badge variant="teal" className="mb-6">
                Ocean Teal — Premium Light System
              </Badge>
              <h1 className="font-display text-hero text-white">
                Precision audio commerce, architected from the ground up.
              </h1>
              <p className="text-body text-white/80 mt-6 max-w-2xl">
                This Phase 1 baseline establishes the TIDE repository structure,
                11-task assessment architecture, Git workflow, and centralized
                Ocean Teal design system shared across the storefront and all
                three role-based dashboards.
              </p>
              <div className="flex flex-wrap items-center gap-4 mt-8">
                <Button
                  variant="accent"
                  size="lg"
                  rightIcon={<ArrowRight className="h-4 w-4" />}
                  onClick={() => setModalOpen(true)}
                >
                  Preview Modal Primitive
                </Button>
                <Button
                  variant="surface-light"
                  size="lg"
                  leftIcon={<ShoppingBag className="h-4 w-4" />}
                  onClick={() =>
                    pushToast(
                      'success',
                      'Design System Verified',
                      'Ocean Teal tokens and interactive toast feedback are ready.'
                    )
                  }
                >
                  Trigger Toast Feedback
                </Button>
              </div>
            </div>
          </div>
        </section>

        {/* Color Palette Section (60-30-10) */}
        <section id="palette" className="tide-container py-16">
          <div className="mb-8">
            <p className="text-caption uppercase tracking-widest font-semibold text-tide-accent-hover">
              Rule 4 — 60-30-10 Color Rule
            </p>
            <h2 className="font-display text-section mt-2">Ocean Teal Color Tokens</h2>
            <p className="text-supporting text-tide-muted mt-2 max-w-2xl">
              Consistent semantic tokens prevent ad-hoc colors across the storefront,
              authentication screens, User, Sales Person, and Admin dashboards.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {COLOR_TOKENS.map((token) => (
              <Card key={token.hex} padded={false} interactive className="overflow-hidden">
                <div className={`h-24 p-4 flex items-end justify-between ${token.className}`}>
                  <span className={`text-caption font-semibold uppercase tracking-wide ${token.text}`}>
                    {token.ratio}
                  </span>
                  <span className={`text-caption font-mono ${token.text}`}>
                    {token.hex}
                  </span>
                </div>
                <div className="p-4">
                  <p className="font-display font-semibold text-supporting text-tide-text">
                    {token.name}
                  </p>
                </div>
              </Card>
            ))}
          </div>
        </section>

        {/* Typography & 8-Point Grid */}
        <section id="typography" className="tide-container py-16 border-t border-tide-border">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            <div>
              <p className="text-caption uppercase tracking-widest font-semibold text-tide-accent-hover">
                Rule 3 — Responsive Type Scale
              </p>
              <h2 className="font-display text-section mt-2">
                Plus Jakarta Sans &amp; Inter
              </h2>
              <Card className="mt-6 flex flex-col gap-4">
                <div>
                  <span className="text-caption text-tide-muted">Page Heading · clamp(32px → 40px)</span>
                  <p className="font-display text-page">TIDE Studio Series</p>
                </div>
                <div className="border-t border-tide-border pt-4">
                  <span className="text-caption text-tide-muted">Section Heading · clamp(24px → 32px)</span>
                  <p className="font-display text-section">Featured Audio</p>
                </div>
                <div className="border-t border-tide-border pt-4">
                  <span className="text-caption text-tide-muted">Card Heading · clamp(18px → 20px)</span>
                  <p className="font-display text-card">TIDE ANC-1 Wireless Headphones</p>
                </div>
                <div className="border-t border-tide-border pt-4">
                  <span className="text-caption text-tide-muted">Body · 16px / Supporting · 14px / Caption · 12px</span>
                  <p className="text-body mt-1">
                    Balanced acoustic clarity engineered for all-day studio and travel listening.
                  </p>
                  <p className="text-supporting text-tide-muted mt-1">
                    Backend-verified pricing, inventory checks, and Razorpay Test Mode checkout.
                  </p>
                  <p className="text-caption text-tide-muted uppercase tracking-wider mt-1">
                    SKU · TD-HP-001 · IN STOCK
                  </p>
                </div>
              </Card>
            </div>

            <div>
              <p className="text-caption uppercase tracking-widest font-semibold text-tide-accent-hover">
                Rule 2 — Eight Point Grid
              </p>
              <h2 className="font-display text-section mt-2">Spacing System</h2>
              <Card className="mt-6 flex flex-col gap-4">
                {SPACING_STEPS.map((px) => (
                  <div key={px} className="flex items-center gap-4">
                    <span className="w-14 text-caption font-mono font-medium text-tide-secondary shrink-0">
                      {px}px
                    </span>
                    <div className="flex-1 bg-tide-bg rounded-full h-4 overflow-hidden">
                      <div
                        className="h-full bg-tide-accent rounded-full transition-all duration-300"
                        style={{ width: `${Math.min((px / 96) * 100, 100)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </Card>
            </div>
          </div>
        </section>

        {/* Reusable UI Components */}
        <section id="components" className="tide-container py-16 border-t border-tide-border">
          <div className="mb-8">
            <p className="text-caption uppercase tracking-widest font-semibold text-tide-accent-hover">
              Rule 1 &amp; Rule 7 — Reusable Primitives &amp; Micro Interactions
            </p>
            <h2 className="font-display text-section mt-2">Centralized Component Library</h2>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card>
              <CardHeader>
                <CardTitle>Buttons, Badges &amp; Actions</CardTitle>
                <CardDescription>Hover, press, loading, and accessible focus states.</CardDescription>
              </CardHeader>
              <div className="flex flex-wrap gap-2">
                <Button variant="primary">Primary</Button>
                <Button variant="accent">Accent</Button>
                <Button variant="outline">Outline</Button>
                <Button variant="ghost">Ghost</Button>
                <Button variant="primary" loading>Loading</Button>
                <Button
                  variant="outline"
                  size="icon"
                  aria-label="Toggle wishlist sample"
                  onClick={() => {
                    const next = !liked;
                    setLiked(next);
                    pushToast(
                      'info',
                      next ? 'Saved to Wishlist' : 'Removed from Wishlist',
                      'Micro-interaction state preview.'
                    );
                  }}
                >
                  <Heart
                    className={`h-5 w-5 transition-transform duration-200 ${
                      liked ? 'fill-tide-accent text-tide-accent scale-110' : 'text-tide-secondary'
                    }`}
                  />
                </Button>
              </div>
              <div className="flex flex-wrap gap-2 mt-6 pt-4 border-t border-tide-border">
                <Badge variant="neutral">Neutral</Badge>
                <Badge variant="accent">Featured</Badge>
                <Badge variant="solid">Admin Role</Badge>
                <Badge variant="teal">Verified</Badge>
                <Badge variant="danger">Error State</Badge>
              </div>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Inputs &amp; Dropdowns</CardTitle>
                <CardDescription>Consistent form validation styling across Auth &amp; CRUD.</CardDescription>
              </CardHeader>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Input
                  label="Search Products"
                  placeholder="Headphones, earbuds..."
                  value={sampleInput}
                  onChange={(e) => setSampleInput(e.target.value)}
                  leftIcon={<Search className="h-4 w-4" />}
                  hint="Live backend query added in Phase 4"
                />
                <Select
                  label="Category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  options={[
                    { value: 'headphones', label: 'Headphones' },
                    { value: 'earbuds', label: 'Earbuds' },
                    { value: 'speakers', label: 'Speakers' },
                    { value: 'accessories', label: 'Accessories' },
                  ]}
                />
              </div>
              <div className="mt-4">
                <Input
                  label="Validation Example"
                  defaultValue="invalid-email"
                  error="Please enter a valid email address."
                />
              </div>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Skeleton Loader</CardTitle>
                <CardDescription>Used while fetching products, carts, and dashboard tables.</CardDescription>
              </CardHeader>
              <div className="max-w-xs">
                <ProductCardSkeleton />
              </div>
            </Card>

            <div className="flex flex-col gap-6">
              <EmptyState
                icon={<Headphones className="h-6 w-6" />}
                title="Empty State Pattern"
                description="Clean feedback when a wishlist, cart, or filtered search returns zero items."
                action={
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => pushToast('info', 'Filters Reset', 'Sample empty state action.')}
                  >
                    Clear Filters
                  </Button>
                }
              />
              <ErrorState
                title="Sample Error State"
                message="Displayed cleanly when an API call or payment verification fails."
                onRetry={() => pushToast('error', 'Retry Triggered', 'Simulated error recovery flow.')}
              />
            </div>
          </div>
        </section>

        {/* Roadmap Table */}
        <section id="roadmap" className="tide-container py-16 border-t border-tide-border">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
            <div>
              <p className="text-caption uppercase tracking-widest font-semibold text-tide-accent-hover">
                Phased Delivery Plan
              </p>
              <h2 className="font-display text-section mt-2">Architecture &amp; Execution Phases</h2>
            </div>
            <div className="flex items-center gap-2 text-supporting text-tide-muted">
              <ShieldCheck className="h-4 w-4 text-tide-accent-hover" />
              All 11 assessment tasks mapped in <code className="font-mono text-tide-secondary">ARCHITECTURE.md</code>
            </div>
          </div>

          <Table>
            <TableHead>
              <TableRow>
                <TableHeader>Phase</TableHeader>
                <TableHeader>Deliverable Scope</TableHeader>
                <TableHeader>Status</TableHeader>
              </TableRow>
            </TableHead>
            <TableBody>
              {PHASE_ROWS.map((row) => (
                <TableRow key={row.phase}>
                  <TableCell className="font-display font-semibold text-tide-secondary whitespace-nowrap">
                    {row.phase}
                  </TableCell>
                  <TableCell>{row.scope}</TableCell>
                  <TableCell>
                    {row.status === 'Completed' ? (
                      <Badge variant="teal">
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        Completed
                      </Badge>
                    ) : row.status === 'Next' ? (
                      <Badge variant="accent">
                        <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                        Next
                      </Badge>
                    ) : (
                      <Badge variant="neutral">Pending</Badge>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </section>
      </main>

      <footer className="border-t border-tide-border bg-tide-surface">
        <div className="tide-container py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-supporting text-tide-muted">
          <div className="inline-flex items-center gap-2 font-display font-semibold text-tide-secondary">
            <Waves className="h-4 w-4 text-tide-accent" aria-hidden="true" />
            TIDE E-Commerce
          </div>
          <p className="text-caption">Phase 1 Foundation · Ocean Teal Design System</p>
        </div>
      </footer>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Reusable Modal Component"
        description="Accessible dialog with Escape-key dismissal, backdrop click, and focus styling."
        footer={
          <>
            <Button variant="ghost" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                setModalOpen(false);
                pushToast('success', 'Confirmed', 'Modal transition verified.');
              }}
            >
              Confirm Action
            </Button>
          </>
        }
      >
        <p className="text-supporting text-tide-muted">
          This shared modal primitive will power quick-confirmations, product
          creation/editing dialogs, role updates, and delete warnings across all
          dashboards without introducing inconsistent page-specific UI.
        </p>
      </Modal>

      <ToastViewport toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
