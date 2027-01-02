# TIDE — Role-Based E-Commerce Platform

> Built for the Full Stack Developer Internship Technical Assessment. Currently at **Phase 7 (Admin & Sales Person Dashboards)**.

## Tech Stack

- **Frontend:** React 18, Vite, JavaScript, Tailwind CSS, Lucide React *(Three.js, React Three Fiber, Drei, GSAP ScrollTrigger planned in Phase 8)*
- **Backend:** Node.js, Express.js, MongoDB / Mongoose 9, JWT, bcrypt 6, Cloudinary SDK v2, Helmet, CORS, Express Rate Limit, Zod 4
- **Testing:** Node.js built-in test runner, Supertest, `mongodb-memory-server` 12
- **Security Audit:** `npm --prefix backend audit` & `--omit=dev` → **0 vulnerabilities**
- **Integrations:** Cloudinary (signed direct browser uploads), Razorpay (Test Mode in Phase 6)
- **Deployment:** Vercel (frontend), Render (backend) *(Phase 10)*

## Project Structure

- `frontend/` — React + Vite storefront, dashboards, and Ocean Teal design system
- `backend/` — Express REST API, Mongoose models, RBAC, Cloudinary & Razorpay services
- `ARCHITECTURE.md` — System design, database schemas, API contract, and 11-task assessment traceability

## Environment Variables

Copy the example templates without committing real secrets:

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```

See [`.env.example`](.env.example) for the complete list of required keys.

## Local Setup & Commands

```bash
# Frontend design system showcase
cd frontend
npm install
npm run dev

# Backend API (requires backend/.env with MONGODB_URI and JWT_SECRET >= 32 chars)
# Defaults to PORT=5001 locally (avoids macOS AirPlay Receiver on port 5000); Render sets PORT in production
cd backend
npm install
npm run dev

# Backend automated integration tests (Phase 2 + Phase 3, isolated mongodb-memory-server)
cd backend
npm test

# Dependency security audit (0 vulnerabilities in both prod and dev)
npm --prefix backend audit
npm --prefix backend audit --omit=dev

# Explicit idempotent demo account seeding (never runs automatically on server startup)
# Requires SEED_ADMIN_PASSWORD, SEED_SALES_PASSWORD, SEED_USER_PASSWORD in backend/.env
cd backend
npm run seed:demo
```

## Cloudinary Configuration

1. Create a Cloudinary account and obtain `Cloud Name`, `API Key`, and `API Secret`.
2. Add the following to `backend/.env` (never commit real secrets):
   - `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `CLOUDINARY_UPLOAD_FOLDER=tide-ecommerce/products`
3. Add `VITE_CLOUDINARY_CLOUD_NAME` and `VITE_API_BASE_URL` to `frontend/.env`.
4. Uploads use signed parameters from `POST /api/uploads/cloudinary-signature` (`overwrite: false`, owner-scoped `publicId`, JPEG/PNG/WebP, max 5 MB, up to 8 images/product). Raw image bytes never pass through the Node.js server.

## Development Phases

- [x] **Phase 1:** Workspace setup, assessment PDF analysis, architecture, GitHub init & Ocean Teal design system
- [x] **Phase 2:** MongoDB schemas (integer paise), Express security, JWT/bcrypt authentication, live-DB RBAC & automated tests *(PR #1 merged: `f8bbe51`)*
- [x] **Phase 3:** Product CRUD, soft deletion, ownership & image-asset enforcement, search/filter/sort/pagination, signed Cloudinary uploads, reusable Product Management UI & 0-vuln audit *(PR #2 merged: `9a322be`)*
- [x] **Phase 4:** Premium Ocean Teal storefront (`Home`, `Products`, `Product Details`, `Login`, `Register`, `Profile`, role-protected `Manage Products`), URL-synced search/filters, 12 original Cloudinary-backed demo products across 6 categories, responsive verification & screenshots *(PR #3 merged: `758e908`)*
- [x] **Phase 5:** Persistent Wishlist & Shopping Cart APIs (atomic concurrency-safe updates, live integer-paise totals, no stock reservation), `CartContext` & `WishlistContext`, live navbar counts, `/wishlist` & `/cart` pages, `29/29` backend tests, `0` audit vulnerabilities, and `36/36` true CDP viewport checks (`320px–2560px`) *(PR #4 & PR #5 merged: `ebdf530`)*
- [x] **Phase 6:** Official Razorpay Test Mode SDK checkout (`rzp_test_*`), durable `checkoutAttemptId` idempotency, constant-time HMAC SHA-256 verification, replica-set MongoDB transaction finalization (`session.withTransaction`), explicit payment/order state transitions, atomic purchased-only cart cleanup, reconciliation, `/checkout`, `/orders`, `/orders/:id`, `39/39` backend tests (`MongoMemoryReplSet`), `15/15` frontend tests, live Test Mode payment capture verified (`TIDE-2027-2935DD16`, ₹6,998.00) & `54/54` CDP viewport checks *(PR #6 merged: `f0b436b`)*
- [x] **Phase 7:** Role-protected Admin Dashboard (`/admin`, `/admin/users`, `/admin/products`, `/admin/orders`) and Sales Person Dashboard (`/sales`, `/sales/products`, `/sales/orders`), MongoDB aggregation stats (`/api/stats/admin`, `/api/stats/sales`), mixed-seller line-item isolation, guarded forward fulfillment transitions with manual cancellation disabled (`409 MANUAL_CANCELLATION_DISABLED`), authoritative `gatewayCaptureVerified` reconciliation tracking alongside `signatureVerified`, serialized replica-set `SystemGuard` transaction for last-admin protection (`PATCH /api/users/:id/role`), enhanced `ProductManager` search/filter/pagination, Ocean Teal SVG charts, `46/46` backend tests (`MongoMemoryReplSet`), `15/15` frontend tests, `0` audit vulns & `63/63` CDP viewport checks (`320px–2560px`) *(PR #7 open)*
- [ ] **Phase 8:** Cinematic Three.js hero, 6 cinematic techniques, ScrollTrigger & micro interactions
- [ ] **Phase 9:** Responsive testing, performance, accessibility & security verification
- [ ] **Phase 10:** Deployment, documentation (`IMPLEMENTATION_REPORT.md`), screenshots & final submission

## Test Credentials (Disposable Demo Accounts)

Demo accounts are created explicitly via `npm --prefix backend run seed:demo` using environment variables (`SEED_*_EMAIL` / `SEED_*_PASSWORD` in `backend/.env`). No privileged passwords are hardcoded in source control.

| Role | Default Email (overridable via env) | Password Source |
| --- | --- | --- |
| Admin | `admin@tide.demo` | `SEED_ADMIN_PASSWORD` |
| Sales Person | `sales@tide.demo` | `SEED_SALES_PASSWORD` |
| User | `user@tide.demo` | `SEED_USER_PASSWORD` |

## Live URLs (Added in Phase 10)

- Frontend (Vercel): *Pending Phase 10*
- Backend (Render): *Pending Phase 10*
