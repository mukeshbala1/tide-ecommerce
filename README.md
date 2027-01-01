# TIDE — Role-Based E-Commerce Platform

> Built for the Full Stack Developer Internship Technical Assessment. Currently at **Phase 2 (Database, Authentication & RBAC)**.

## Tech Stack

- **Frontend:** React 18, Vite, JavaScript, Tailwind CSS, Lucide React *(Three.js, React Three Fiber, Drei, GSAP ScrollTrigger planned in Phase 8)*
- **Backend:** Node.js, Express.js, MongoDB / Mongoose, JWT, bcrypt, Helmet, CORS, Express Rate Limit, Zod
- **Testing:** Node.js built-in test runner, Supertest, `mongodb-memory-server`
- **Integrations:** Cloudinary (signed uploads), Razorpay (Test Mode) *(Phases 3 & 6)*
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
cd backend
npm install
npm run dev

# Backend automated integration tests (uses isolated mongodb-memory-server)
cd backend
npm test

# Explicit idempotent demo account seeding (never runs automatically on server startup)
# Requires SEED_ADMIN_PASSWORD, SEED_SALES_PASSWORD, SEED_USER_PASSWORD in backend/.env
cd backend
npm run seed:demo
```

## Development Phases

- [x] **Phase 1:** Workspace setup, assessment PDF analysis, architecture, GitHub init & Ocean Teal design system
- [x] **Phase 2:** MongoDB schemas (integer paise), Express security, JWT/bcrypt authentication, live-DB RBAC & automated tests
- [ ] **Phase 3:** Product CRUD, ownership restrictions & Cloudinary integration
- [ ] **Phase 4:** Storefront, product pages, search & filters
- [ ] **Phase 5:** Wishlist & cart
- [ ] **Phase 6:** Razorpay checkout, payment verification & order management
- [ ] **Phase 7:** Admin & Sales Person dashboards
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
