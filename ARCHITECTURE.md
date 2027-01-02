# TIDE — Architecture & Assessment Mapping

## 1. Overview

**TIDE** is a role-based e-commerce platform built for the **Full Stack Developer Internship Technical Assessment** (`FullStack_Intern_Technical_Assessment.pdf`). It uses a clean monorepo layout separating the React + Vite frontend (`frontend/`) and Node.js + Express + MongoDB backend (`backend/`).

## 2. Assessment Requirements Traceability (11 Tasks)

| # | Assessment Task | Planned Phase | Key Implementation |
| --- | --- | --- | --- |
| 1 | Project Setup & GitHub Repo | Phase 1 | Monorepo `frontend/` + `backend/`, `.gitignore`, `.env.example`, baseline commit on `main` |
| 2 | Database Design | Phase 2 | Mongoose schemas: `User`, `Product`, `Cart`, `Wishlist`, `Order` with indexes & refs |
| 3 | Authentication & RBAC | Phase 2 | `bcrypt` password hashing, JWT tokens, backend role middleware (`admin`, `sales`, `user`), safe public registration |
| 4 | Product CRUD + Cloudinary | Phase 3 | Public list/search/filter API, ownership-checked CRUD, signed direct-to-Cloudinary uploads storing URLs only |
| 5 | Product Listing, Search & Filters | Phase 4 | Responsive product grid, backend-driven keyword/category/price filters, role-adaptive navbar |
| 6 | Wishlist & Cart | Phase 5 | Add/remove wishlist, cart with adjustable quantities and live item count badge |
| 7 | Razorpay Checkout (Test Mode) | Phase 6 | Backend order creation, HMAC SHA-256 signature verification, amount/currency validation, order creation & cart clear |
| 8 | Order History & Role Dashboards | Phase 6 & 7 | User order history, Sales Person owned-product orders & stats, Admin all orders, users/roles & platform stats |
| 9 | Git Workflow Practice | Ongoing | 8–10+ meaningful milestone commits, feature branch merged into `main` via Pull Request |
| 10 | Deployment | Phase 10 | Backend → Render, Frontend → Vercel, MongoDB Atlas, live end-to-end verification |
| 11 | README & Submission | Phase 10 | Complete `README.md` (with screenshots & live URLs) + mandatory `IMPLEMENTATION_REPORT.md` |

## 3. Repository Structure

```text
tide-ecommerce/
├── .gitignore
├── .env.example
├── ARCHITECTURE.md
├── README.md
├── backend/
│   ├── .env.example
│   ├── package.json
│   └── src/
│       ├── app.js              # Express app factory (security, CORS, routes, errors)
│       ├── server.js           # Bootstraps DB connection & HTTP server
│       ├── config/             # env, db, cloudinary, razorpay
│       ├── models/             # User, Product, Cart, Wishlist, Order
│       ├── middleware/         # auth, authorize, validate, rateLimit, errorHandler
│       ├── controllers/        # Domain business logic
│       ├── routes/             # REST endpoints mounted under /api
│       ├── validators/         # Request schema validation
│       ├── utils/              # ApiError, asyncHandler, tokens, signatures
│       └── seeds/              # Disposable demo accounts & initial catalog
└── frontend/
    ├── .env.example
    ├── index.html              # Plus Jakarta Sans & Inter fonts
    ├── package.json
    ├── postcss.config.js
    ├── tailwind.config.js      # Ocean Teal 60-30-10 tokens, 8pt grid, clamp scale
    ├── vite.config.js
    └── src/
        ├── main.jsx
        ├── App.jsx
        ├── styles/tokens.css   # CSS custom properties & base typography
        ├── lib/cn.js           # Class merge helper
        ├── components/ui/      # Centralized reusable design-system primitives
        ├── components/layout/  # Storefront & dashboard shells
        ├── context/            # Auth, Cart, Wishlist, Toast providers
        ├── services/           # Axios/fetch API layer
        ├── hooks/              # Media, reduced motion, debounce
        ├── pages/              # Storefront, auth, product, checkout, dashboards
        └── three/              # Interactive 3D headphone hero & ScrollTrigger (Phase 8)
```

## 4. Database Schema Design (MongoDB / Mongoose)

> **Monetary Convention:** All persisted prices and order totals are stored strictly as **non-negative integers in paise** (`INR × 100`, e.g., `₹12,999.00` → `1299900`). This eliminates floating-point rounding errors and matches Razorpay's integer paise API directly. Display strings (`priceRupees`, `totalAmountRupees`) are exposed as Mongoose virtuals and helper functions (`paiseToRupees`).

### `User` (`backend/src/models/User.js`)
- `name`: String, required, trimmed (2–80 chars)
- `email`: String, required, unique, lowercase, trimmed, validated format
- `passwordHash`: String, required, `select: false` (bcrypt hash, configurable via `BCRYPT_SALT_ROUNDS`, default `12`)
- `role`: Enum `['user', 'sales', 'admin']`, default `'user'`, indexed
- `isActive`: Boolean, default `true`, indexed
- `timestamps`: `createdAt`, `updatedAt`
- Indexes: `{ role: 1, isActive: 1 }`; `toJSON` strips `passwordHash` and `__v`

### `Product` (`backend/src/models/Product.js`)
- `name`: String, required, trimmed (2–140 chars)
- `slug`: String, required, unique, lowercase URL-safe
- `description`: String, required (10–3000 chars)
- `category`: Enum `['Headphones', 'Earbuds', 'Smartwatches', 'Speakers', 'Accessories', 'Backpacks']`, indexed
- `pricePaise`: Integer, required, min `0`, indexed (virtual `priceRupees`)
- `stock`: Integer, required, min `0`, default `0`
- `images`: Array (max 8) of `{ url: String (http/https), publicId: String, alt: String }`
- `owner`: ObjectId ref `'User'`, required, indexed
- `featured`: Boolean, default `false`, indexed
- `isActive`: Boolean, default `true`, indexed
- `timestamps`
- Indexes: text index on `{ name, description }`, `{ category: 1, pricePaise: 1, isActive: 1 }`, `{ owner: 1, createdAt: -1 }`, `{ featured: 1, isActive: 1 }`

### `Cart` (`backend/src/models/Cart.js`)
- `user`: ObjectId ref `'User'`, required, unique
- `items`: Array of `{ product: ObjectId ref 'Product', quantity: Integer (1–99) }` with validator rejecting duplicate product references
- `timestamps`

### `Wishlist` (`backend/src/models/Wishlist.js`)
- `user`: ObjectId ref `'User'`, required, unique
- `products`: Array of ObjectId ref `'Product'` with validator rejecting duplicate product references
- `timestamps`

### `Order` (`backend/src/models/Order.js`)
- `orderNumber`: String, required, unique, uppercase matching `/^TIDE-[A-Z0-9-]+$/`
- `user`: ObjectId ref `'User'`, required, indexed
- `items`: Non-empty array of `{ product, owner, nameSnapshot, imageSnapshot, unitPricePaise, quantity (1–99), lineTotalPaise }`
- `currency`: Enum `['INR']`, default `'INR'`
- `totalAmountPaise`: Integer, required, min `0` (`pre('validate')` enforces `lineTotalPaise === unitPricePaise * quantity` and `totalAmountPaise === Σ lineTotalPaise`; virtual `totalAmountRupees`)
- `shippingAddress`: `{ fullName, phone, line1, line2, city, state, postalCode }`
- `payment`: `{ provider: 'razorpay', razorpayOrderId, razorpayPaymentId, signatureVerified, verifiedAt }`
- `paymentStatus`: Enum `['pending', 'paid', 'failed', 'refunded']`, default `'pending'`
- `orderStatus`: Enum `['pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled']`, default `'pending'`
- `timestamps`
- Indexes: `{ user: 1, createdAt: -1 }`, `{ 'items.owner': 1, createdAt: -1 }`, sparse unique on `payment.razorpayOrderId` & `payment.razorpayPaymentId`

## 5. Authentication & Role Permission Matrix (Phase 2 Implemented)

### Authentication Workflow
1. **Register (`POST /api/auth/register`)**: Zod validates body & normalizes email. If `role` is provided and is `admin`/`sales`, request is **explicitly rejected with HTTP `403` (`ROLE_ESCALATION_FORBIDDEN`)**. Password is hashed with `bcrypt` and user is saved with `role: 'user'`. Returns JWT + safe user profile.
2. **Login (`POST /api/auth/login`)**: Verifies password with `bcrypt.compare`, checks `isActive` (returns `403` if inactive), issues JWT (`issuer`, `audience`, expiry from `JWT_EXPIRES_IN`).
3. **Authorize (`authenticate` middleware)**: Verifies Bearer JWT signature/expiry/issuer/audience (`401` on missing/invalid/expired), then **re-reads live `role` and `isActive` from MongoDB** (`403` if deactivated or role revoked), so stale JWT claims cannot retain revoked privileges.

| Resource / Action | `user` | `sales` | `admin` | Unauthenticated |
| --- | :---: | :---: | :---: | :---: |
| `GET /api/health`, `GET /api/health/ready` | Allow | Allow | Allow | Allow |
| `POST /api/auth/register`, `POST /api/auth/login` | Allow | Allow | Allow | Allow (rate limited) |
| `GET /api/auth/me` | Own | Own | Own | `401` |
| `GET /api/users` | `403` | `403` | Allow | `401` |
| `GET /api/users/:userId` | Own only (`403` others) | Own only (`403` others) | Any | `401` |
| `GET /api/products`, `GET /api/products/:id` | Active only | Active only | Active only | Active only |
| `GET /api/products/mine/list` | `403` | Own products | All (incl. inactive) | `401` |
| `POST /api/products` | `403` | Own (`featured` blocked) | Any (`featured` allowed) | `401` |
| `PATCH /api/products/:id` | `403` | Own only (`403` others) | Any (`featured`/`isActive`) | `401` |
| `DELETE /api/products/:id` (soft delete) | `403` | Own only (`403` others) | Any | `401` |
| `POST /api/uploads/cloudinary-signature` | `403` | Allow (owner-scoped ID) | Allow | `401` |
| Sales-gated middleware (`authorizeRoles('sales','admin')`) | `403` | Allow | Allow | `401` |
| Product ownership middleware (`requireProductOwnership`) | `403` | Own only (`403` others) | Any | `401` |

## 6. REST API Contract

### Implemented (Phases 2 & 3)
- `GET /api/health` — Liveness probe
- `GET /api/health/ready` — MongoDB readiness probe (`200` connected, `503` disconnected)
- `POST /api/auth/register` — Public; creates `'user'` role only (`403` on role escalation, `409` on duplicate email)
- `POST /api/auth/login` — Public; verifies bcrypt hash & active status, returns JWT + safe profile
- `GET /api/auth/me` — Auth required; returns live user profile without `passwordHash`
- `GET /api/users` — Auth: `admin` only; lists safe user profiles
- `GET /api/users/:userId` — Auth: resource owner or `admin` (`400` on invalid ObjectId)
- `GET /api/products` — Public; active catalog only. Query params:
  - `q` (safe escaped regex keyword across `name`, `description`, `category`)
  - `category` (`Headphones` | `Earbuds` | `Smartwatches` | `Speakers` | `Accessories` | `Backpacks`)
  - `minPrice`, `maxPrice` (**INR rupees** — converted server-side via `Math.round(val * 100)` to integer `pricePaise`)
  - `featured` (`true` | `false`), `inStock` (`true` | `false`)
  - `sort` (`newest` | `price_asc` | `price_desc` | `name_asc` | `name_desc`)
  - `page` (default `1`), `limit` (default `12`, max `50`)
- `GET /api/products/mine/list` — Auth: `sales` (owned products) | `admin` (all products, optional `includeInactive`)
- `GET /api/products/:id` — Public; active product detail only (`404` for inactive/missing)
- `POST /api/products` — Auth: `sales` | `admin`; body uses integer `pricePaise`, assigns `owner` from JWT, validates Cloudinary image ownership
- `PATCH /api/products/:id` — Auth: `admin` (any) | `sales` (owned only); protects `featured` & `isActive` for admin
- `DELETE /api/products/:id` — Auth: `admin` (any) | `sales` (owned only); soft-deletes (`isActive: false`) to preserve historical orders
- `POST /api/uploads/cloudinary-signature` — Auth: `sales` | `admin`; returns short-lived signed parameters (`overwrite: false`, unique owner-scoped `publicId`, JPEG/PNG/WebP, max `5 MB`, max `8` images/product). Raw files upload directly from browser → Cloudinary; `CLOUDINARY_API_SECRET` never leaves the backend.
- `GET /api/wishlist` — Auth required; returns authenticated user's persisted wishlist (flags inactive/removed items safely)
- `POST /api/wishlist/items/:productId` — Auth required; atomically adds active product (`$addToSet`, prevents duplicates)
- `DELETE /api/wishlist/items/:productId` — Auth required; removes item even if inactive/deleted
- `GET /api/cart` — Auth required; returns cart with live DB prices in integer paise, stock/availability flags, `itemCount`, `totalQuantity`, `subtotalPaise`, and `canCheckout`
- `POST /api/cart/items` — Auth required; atomically adds/increments quantity with stock checks (no stock reservation) and strict schema rejecting client prices/userId
- `PATCH /api/cart/items/:productId` — Auth required; sets validated integer quantity (`1..min(stock, 99)`)
- `DELETE /api/cart/items/:productId` — Auth required; removes single line item
- `DELETE /api/cart` — Auth required; clears authenticated user's cart
- `POST /api/payments/razorpay/order` — Auth required; durable customer-scoped `checkoutAttemptId` idempotency (persists `checkoutCreationState: 'initializing'` before calling Razorpay, reuses existing `'ready'` order, marks timeouts `'ambiguous'`), validates shipping address & cart stock, computes authoritative `totalAmountPaise` from DB, enforces `rzp_test_*` Test Mode
- `POST /api/payments/razorpay/verify` — Auth required (owner only); constant-time HMAC SHA-256 verification + external Razorpay payment fetch (strictly outside DB transaction) + MongoDB replica-set transaction (`session.withTransaction`) atomically coordinating conditional stock decrement (zero partial deductions), purchased-only cart cleanup, `cartCleared`, `inventoryDeducted`, explicit payment/order state transitions, and preserved `fulfillmentIssue` reporting on repeated calls
- `POST /api/payments/razorpay/failed` — Auth required (owner only); atomic conditional update (`pending|failed` only) so delayed failure/cancel callbacks never overwrite `paid` orders; preserves cart & stock
- `POST /api/payments/razorpay/reconcile/:orderId` — Auth required (owner or `admin`); recovers captured Razorpay payments outside the DB transaction and finalizes inside `session.withTransaction`, keeping `needsReconciliation` accurate on repeated calls
- `GET /api/orders/mine` — Auth required; paginated order history scoped strictly to `req.user._id`
- `GET /api/orders/:id` — Auth required; strict owner or `admin` access
- `GET /api/stats/admin` — Auth (`admin` only); pure MongoDB aggregations (`users`, `products`, `orders`, integer-paise `revenue` separating `fulfilledPaidPaise` vs `reconciliationHoldPaise` and accepting either `signatureVerified` or server-reconciled `gatewayCaptureVerified` while excluding unpaid/failed/refunded, `orderStatusBreakdown`, `revenueTrend`, `recentOrders`, `lowStockProducts`)
- `GET /api/stats/sales` — Auth (`sales` | `admin`); `$unwind` + seller `$match` scoping metrics strictly to `req.user._id` owned products and authoritatively verified line-item snapshots (mixed-seller safe)
- `GET /api/users` — Auth (`admin` only); supports `q`, `role`, `isActive`, `page`, `limit` (strips `passwordHash`)
- `PATCH /api/users/:id/role` — Auth (`admin` only); serialized inside a MongoDB replica-set transaction via a shared `SystemGuard` write-lock document, revalidating the acting admin inside the transaction and enforcing `409 LAST_ADMIN_PROTECTED` against concurrent multi-admin demotions
- `GET /api/orders` — Auth (`admin` only); supports `q` (orderNumber), `paymentStatus`, `orderStatus`, `reconciliation`, `page`, `limit`
- `GET /api/orders/sales` — Auth (`sales` | `admin`); returns only authenticated seller's line items, `sellerSubtotalPaise`, `sellerUnits`, and broad `shippingRegion` (omits cross-seller totals, other sellers' items, payment IDs, and street/phone data)
- `PATCH /api/orders/:id/status` — Auth (`admin` only); atomic conditional update enforcing forward `ORDER_TRANSITIONS` for authoritatively verified orders (`signatureVerified` or `gatewayCaptureVerified`) with `inventoryDeducted: true` and no `fulfillmentIssue`; rejects unsafe manual cancellation (`409 MANUAL_CANCELLATION_DISABLED`) until verified gateway cancel/refund workflows exist

### Cloudinary Upload Architecture
1. Browser validates MIME (`image/jpeg`, `image/png`, `image/webp`) and file size (≤ 5 MB).
2. Frontend calls `POST /api/uploads/cloudinary-signature` with `{ fileName, mimeType, fileSize }`.
3. Backend verifies role (`admin` | `sales`), generates unique `public_id = <uploadFolder>/<userId>/<uuid>`, signs `{ allowed_formats, overwrite: false, public_id, timestamp }` with `cloudinary.utils.api_sign_request`, and returns `{ cloudName, apiKey, timestamp, signature, publicId, uploadUrl }`.
4. Browser uploads directly to Cloudinary via `XMLHttpRequest` (tracking real upload progress %).
5. When creating/updating a product, the backend verifies HTTPS scheme, configured `res.cloudinary.com/<cloudName>/image/upload/` host, and `publicId` ownership prefix before storing `{ url, publicId, alt }` in MongoDB.

### Planned (Phases 4–7)

### Products (`/api/products`)
- `GET /api/products` — Public; supports `q`, `category`, `minPrice`, `maxPrice`, `featured`, `sort`, `page`, `limit`
- `GET /api/products/:id` — Public; single product detail
- `POST /api/products` — Auth: `admin` | `sales` (sets `owner = req.user._id`)
- `PATCH /api/products/:id` — Auth: `admin` (any) | `sales` (owner only)
- `DELETE /api/products/:id` — Auth: `admin` (any) | `sales` (owner only)
- `GET /api/products/mine/list` — Auth: `sales` | `admin` (seller-owned products)

### Uploads (`/api/uploads`)
- `POST /api/uploads/cloudinary-signature` — Auth: `admin` | `sales`; validates file metadata & returns signed upload params without exposing `CLOUDINARY_API_SECRET`

### Cart (`/api/cart`) & Wishlist (`/api/wishlist`)
- `GET /api/cart`, `POST /api/cart/items`, `PATCH /api/cart/items/:productId`, `DELETE /api/cart/items/:productId`, `DELETE /api/cart`
- `GET /api/wishlist`, `POST /api/wishlist/items/:productId`, `DELETE /api/wishlist/items/:productId`

### Payments & Orders (`/api/payments`, `/api/orders`)
- `POST /api/payments/razorpay/order` — Auth; computes authoritative total from DB cart, creates Razorpay order
- `POST /api/payments/razorpay/verify` — Auth; verifies HMAC signature, order ID, amount, currency & payment status before creating `Order` & clearing cart (idempotent against duplicate callbacks)
- `GET /api/orders/mine` — Auth (`user`+); user's own orders
- `GET /api/orders/sales` — Auth (`sales` | `admin`); orders containing seller's products
- `GET /api/orders` — Auth (`admin`); all orders
- `PATCH /api/orders/:id/status` — Auth (`admin`); update order fulfillment status

### Admin & Analytics (`/api/users`, `/api/stats`)
- `GET /api/users` — Auth (`admin`)
- `PATCH /api/users/:id/role` — Auth (`admin`); update user role
- `GET /api/stats/admin` — Auth (`admin`); total revenue, orders, users, products, status breakdown
- `GET /api/stats/sales` — Auth (`sales` | `admin`); seller-scoped revenue, units sold, order count

## 6. Design System — Ocean Teal (Premium Light)

- **60% Background**: `#F0F9F8` (`bg-tide-bg`)
- **30% Secondary**: `#134E4A` (`bg-tide-secondary` / `text-tide-secondary`)
- **10% Accent**: `#14B8A6` (`bg-tide-accent` / `text-tide-accent`)
- **Card Surface**: `#FFFFFF` (`bg-tide-surface`)
- **Primary Text**: `#102F2C` (`text-tide-text`)
- **Secondary Text**: `#526B68` (`text-tide-muted`)
- **Border**: `#D8EAE7` (`border-tide-border`)
- **Headings**: `Plus Jakarta Sans`
- **Body**: `Inter`
- **Spacing**: Strict 8-point grid (`8px, 16px, 24px, 32px, 40px, 48px, 64px, 96px`)
- **Type Scale**: Fluid `clamp()` hierarchy from `48–72px` hero down to `12px` captions
- **3D Studio Scene**: Low-key Ocean Teal studio (`#0B2E2B` → `#061D1B`) planned for Phase 8 with R3F, Drei, GSAP ScrollTrigger, Depth of Field, Scroll Camera, and Exploded View.

## 7. Security Posture

- Passwords hashed with `bcrypt`; `passwordHash` excluded from queries by default.
- Backend RBAC and ownership checks return `401`/`403` on unauthorized access.
- Public registration strictly assigns `role: 'user'`.
- All prices, subtotals, stock checks, and order totals calculated server-side.
- `helmet`, restricted CORS (`CLIENT_ORIGIN`), rate limiting, centralized error handler, and request validation.
- Razorpay Test Mode only; HMAC SHA-256 verification before creating orders.
- Direct-to-Cloudinary signed uploads; no secret keys exposed to frontend.
