# TIDE — Role-Based E-Commerce Platform

> Built for the Full Stack Developer Internship Technical Assessment. Currently at **Phase 1 (Foundation & Design System)**.

## Tech Stack

- **Frontend:** React 18, Vite, JavaScript, Tailwind CSS, Lucide React *(Three.js, React Three Fiber, Drei, GSAP ScrollTrigger planned in Phase 8)*
- **Backend:** Node.js, Express.js, MongoDB Atlas, Mongoose, JWT, bcrypt *(implemented in Phase 2)*
- **Integrations:** Cloudinary (signed uploads), Razorpay (Test Mode)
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

## Local Setup (Phase 1)

```bash
# Frontend design system showcase
cd frontend
npm install
npm run dev
```

## Development Phases

- [x] **Phase 1:** Workspace setup, assessment PDF analysis, architecture, GitHub init & Ocean Teal design system
- [ ] **Phase 2:** MongoDB database, Express backend, authentication & RBAC
- [ ] **Phase 3:** Product CRUD, ownership restrictions & Cloudinary integration
- [ ] **Phase 4:** Storefront, product pages, search & filters
- [ ] **Phase 5:** Wishlist & cart
- [ ] **Phase 6:** Razorpay checkout, payment verification & order management
- [ ] **Phase 7:** Admin & Sales Person dashboards
- [ ] **Phase 8:** Cinematic Three.js hero, 6 cinematic techniques, ScrollTrigger & micro interactions
- [ ] **Phase 9:** Responsive testing, performance, accessibility & security verification
- [ ] **Phase 10:** Deployment, documentation (`IMPLEMENTATION_REPORT.md`), screenshots & final submission

## Test Credentials (Added in Phase 2)

Disposable demo accounts for Admin, Sales Person, and User will be documented here once seeded.

## Live URLs (Added in Phase 10)

- Frontend (Vercel): *Pending Phase 10*
- Backend (Render): *Pending Phase 10*
