# SSR Technologies — Course Platform & Membership Portal

Responsive full-stack web application for **SSR Technologies** featuring a public course catalog, syllabus detail pages, ₹500 computer lab membership card (front/back preview + PNG download + 30 free usage hours), student dashboard, separate secure administrator console, SQLite database persistence, and bilingual English & Telugu validation/error messages.

## Features

- **Public & Student Portal**: Course catalog with mode filters (In-person / Online / Both), detailed syllabi with enrollment, online-only student self-registration, student sign-in via email or 10-digit mobile number, post-login `Buy membership (₹500)?` offer flow, mock Razorpay checkout, interactive front-and-back computer lab membership card with PNG export, and student dashboard showing enrolled courses, progress, membership status, and remaining hours.
- **Administrator Console (`/admin`)**: Separate secure login with server-enforced role checks on every admin API route, institute summary KPIs, searchable & filterable student directory (including adding in-person students), membership issuance and manual remaining-hours adjustments, and course CRUD management.
- **Database & Seed Data**: SQLite (`node:sqlite`) tables for `users`, `courses`, `enrollments`, `memberships`, `membership_hours_log`, `payments`, and `student_sessions`, seeded with the 13 SSR Technologies courses, 2 sample students, and 1 admin account.

## Environment Variables

Copy `.env.example` to `.env` (or configure secrets in your hosting environment):

| Variable | Required | Description |
| :--- | :--- | :--- |
| `PORT` | No | HTTP server port (defaults to `3000`). |
| `DATABASE_PATH` | No | Path to SQLite database file (defaults to `./data/ssr_technologies.db`). |
| `SESSION_SECRET` | Recommended | 32+ character secret used to sign Bearer session tokens (falls back to an ephemeral in-memory key if unset). |
| `ADMIN_EMAIL` | No | Admin account email (defaults to `admin@ssrtechnologies.in`). |
| `ADMIN_PASSWORD` | Recommended | Admin login password. When set, it overrides any first-run claimed password. If unset on first run, open `/admin` to claim the initial password via the setup form. |
| `SEED_STUDENT_PASSWORD` | No | Optional initial password for the 2 seeded sample students (`ananya.reddy@ssrtech.demo`, `karthik.rao@ssrtech.demo`). If unset, they can be activated once on `/login`. |
| `RAZORPAY_KEY_ID` | Optional | Razorpay API Key ID when replacing the mock ₹500 membership checkout. |
| `RAZORPAY_KEY_SECRET` | Optional | Razorpay API Key Secret used on the server to verify Razorpay payment signatures. |

## Setup & Local Run

Requires **Node.js 22.14+**.

```bash
# 1. Install dependencies
npm install

# 2. Configure environment variables
cp .env.example .env

# 3. Start full-stack dev server (Express API + Vite frontend on port 3000)
npm run dev
```

Open `http://localhost:3000` for the public/student platform and `http://localhost:3000/admin` for the administrator portal.

## Production Build & Deploy

```bash
# 1. Type-check and build the frontend bundle into dist/
npm run lint
npm run build

# 2. Run the production Express server (serves API + dist/)
NODE_ENV=production npm start
```

When deploying to Cloud Run or any Node 22 container host, set `NODE_ENV=production`, `SESSION_SECRET`, and `ADMIN_PASSWORD` in your secret manager, and mount persistent storage (or configure `DATABASE_PATH`) if you want SQLite records to survive container restarts.

## Plugging in Razorpay for ₹500 Memberships

The membership checkout route (`POST /api/student/membership/checkout` in `server.ts`) currently records a simulated captured ₹500 payment (`provider: "mock_razorpay"`). To switch to live Razorpay payments:

1. Set `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` in server environment variables.
2. Add an order creation route (`POST /api/student/membership/order`) using the Razorpay REST API (`amount: 50000`, `currency: "INR"`).
3. Launch Razorpay Checkout in `src/pages/MembershipPages.tsx` and post `{ razorpay_order_id, razorpay_payment_id, razorpay_signature }` to `POST /api/student/membership/checkout`.
4. Verify the HMAC-SHA256 signature on the server with `RAZORPAY_KEY_SECRET` before inserting the `memberships` and `payments` rows.
