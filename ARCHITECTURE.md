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

### `User`
- `name`: String, required, trimmed
- `email`: String, required, unique, lowercase, indexed
- `passwordHash`: String, required, `select: false` (bcrypt cost 10–12)
- `role`: Enum `['user', 'sales', 'admin']`, default `'user'` (public register always forces `'user'`)
- `isActive`: Boolean, default `true`
- `timestamps`: `createdAt`, `updatedAt`

### `Product`
- `name`: String, required, trimmed, text-indexed
- `slug`: String, unique
- `description`: String, required
- `category`: String, required, indexed (e.g., `Headphones`, `Earbuds`, `Speakers`, `Accessories`)
- `price`: Number (INR), required, min `0`, indexed
- `stock`: Number, required, min `0`, default `0`
- `images`: Array of `{ url: String, publicId: String }` (Cloudinary URLs only)
- `owner`: ObjectId ref `'User'`, required, indexed (for Sales Person ownership enforcement)
- `featured`: Boolean, default `false`
- `rating`: Number, default `0`
- `isActive`: Boolean, default `true`
- `timestamps`

### `Cart`
- `user`: ObjectId ref `'User'`, required, unique
- `items`: Array of `{ product: ObjectId ref 'Product', quantity: Number (min 1) }`
- `timestamps`

### `Wishlist`
- `user`: ObjectId ref `'User'`, required, unique
- `products`: Array of ObjectId ref `'Product'`
- `timestamps`

### `Order`
- `user`: ObjectId ref `'User'`, required, indexed
- `orderNumber`: String, unique
- `items`: Array of `{ product: ObjectId ref 'Product', owner: ObjectId ref 'User', name: String, image: String, price: Number, quantity: Number }`
- `subtotal`: Number, required (computed server-side)
- `currency`: String, default `'INR'`
- `shippingAddress`: `{ fullName, line1, line2, city, state, postalCode, phone }`
- `payment`: `{ provider: 'razorpay', razorpayOrderId, razorpayPaymentId, status: 'paid' | 'failed', verifiedAt }`
- `status`: Enum `['confirmed', 'processing', 'shipped', 'delivered', 'cancelled']`, default `'confirmed'`
- `timestamps`

## 5. Planned REST API Contract

### Auth (`/api/auth`)
- `POST /api/auth/register` — Public; creates `'user'` role only
- `POST /api/auth/login` — Public; verifies password & returns JWT + safe user profile
- `GET /api/auth/me` — Auth required; returns current user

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
