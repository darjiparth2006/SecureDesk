# SecureDesk — Smart IT Helpdesk & Asset Management Platform

SecureDesk is an enterprise-oriented full-stack IT Helpdesk, Hardware Asset Inventory, SLA Compliance, and AI-Assisted Operations platform built with **React**, **TypeScript**, **Node.js**, **Express**, **Prisma ORM**, **PostgreSQL**, and the **Google Gemini Interactions API**.

---

## Key Capabilities

- **Authentication & Role-Based Access Control (RBAC)**:
  - Custom `scrypt` password hashing (per-user 16-byte random salt + `crypto.timingSafeEqual`), HS256 JWT tokens with `jti` revocation, and in-memory token storage (no `localStorage` / `sessionStorage` tokens)
  - Role enforcement across **Admin**, **Technician**, and **Employee** personas
- **Complete Ticket Management & Workflows**:
  - Ticket queue with search, multi-filter (status, priority, category, technician), sorting, and pagination
  - Enforced lifecycle transitions (`OPEN`, `ASSIGNED`, `IN_PROGRESS`, `PENDING`, `WAITING`, `RESOLVED`, `CLOSED`), public replies vs. staff-only internal notes, attachment metadata validation, and immutable `TicketHistory` timelines
- **IT Asset Lifecycle & Employee Directory**:
  - Hardware inventory with serial/tag uniqueness checks, automated warranty classification (`ACTIVE`, `EXPIRING_SOON`, `EXPIRED`), assignment/return audit logs, and device retirement guards
  - Employee directory and department cost-center management with safe deactivation rules
- **Technician Workload & Capacity Management**:
  - Live capacity utilization (`AVAILABLE`, `BUSY`, `OVERLOADED`, `UNAVAILABLE`), skill tags, average resolution time, and atomic ticket queue reassignment
- **Server-Side Gemini AI Assistance (`@google/genai`)**:
  - Ticket triage analysis (structured summary, category, priority suggestion, diagnostic steps)
  - Tone-selectable reply drafting (`helpful`, `technical`, `concise`) and shift handoff summaries
  - 25-second timeout protection, dedicated AI rate limiting, and zero client-side key exposure
- **SLA Policies & Notifications Center**:
  - Configurable first-response, escalation, and resolution targets per priority with automatic `dueAt` recalculation
  - Real-time SLA health states (`ON_TRACK`, `AT_RISK`, `BREACHED`, `PAUSED`, `MET`), duplicate-safe SLA warning scanner, and top-bar unread notifications popover
- **Analytics, Safe Exports & Audit Logs**:
  - Time-windowed KPI aggregations (MTTR, First-Hour Resolution, SLA Compliance, Fleet Health) with interactive Recharts visualizations
  - Formula-injection-safe CSV and JSON downloads for tickets, assets, technicians, and Admin audit trails
- **Honest Preview Mode**:
  - When PostgreSQL (`DATABASE_URL`) is not configured, backend endpoints return `503 DATABASE_NOT_CONFIGURED` and the UI clearly displays **DEMO DATA Preview** instead of fabricating persistence.

---

## Technology Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 19, TypeScript, Vite 8, Tailwind CSS v4, React Router 7, TanStack Query, React Hook Form, Zod, Recharts, Lucide React |
| **Backend** | Node.js 22, Express 4, TypeScript, Helmet, CORS, `express-rate-limit`, Zod |
| **Database** | PostgreSQL, Prisma ORM 6.19 (16 normalized UUID models) |
| **AI** | `@google/genai` server-side Interactions API (`gemini-helium`) |
| **Testing** | Vitest, Supertest, React Testing Library, jsdom |

---

## Project Structure

```text
├── server.ts                          # Unified Express + Vite/static entry point (port 3000)
├── server/
│   ├── .env.example                   # Server environment template
│   ├── prisma/
│   │   ├── schema.prisma              # 16-model PostgreSQL schema
│   │   ├── seed.ts                    # Idempotent demo organization seed script
│   │   └── migrations/                # Additive SQL migrations
│   └── src/
│       ├── app.ts                     # Express pipeline (Helmet, CORS, rate limiting, JSON errors)
│       ├── config/                    # Env validation & lazy Prisma client
│       ├── controllers/               # Zod-validated HTTP handlers
│       ├── middleware/                # Auth, RBAC, request ID logger, error handler
│       ├── routes/                    # Modular REST API routers (/api/*)
│       ├── services/                  # Business logic (tickets, assets, SLA, AI, reports, audit)
│       └── utils/                     # Scrypt/JWT security, pagination, redacted logger
├── src/
│   ├── components/                    # Design system UI, layout shell, AI panel, domain modals
│   ├── contexts/                      # In-memory AuthContext
│   ├── data/                          # Clearly labeled DEMO DATA for unconfigured preview
│   ├── pages/                         # Lazy-loaded feature pages
│   ├── services/                      # Typed API clients
│   └── utils/                         # SLA status, CSV/JSON export, formatting helpers
└── tests/                             # Backend security/Supertest + frontend RTL unit tests
```

---

## Quick Start (Local Development)

### 1. Install Dependencies & Generate Prisma Client

```bash
npm install
npm run prisma:generate
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env` (never commit `.env` files):

```env
NODE_ENV=development
PORT=3000
CORS_ORIGIN=http://localhost:3000
DATABASE_URL="postgresql://postgres:password@localhost:5432/securedesk?schema=public"
JWT_SECRET="replace-with-a-random-32-plus-character-secret"
GEMINI_API_KEY="your-gemini-api-key"
```

### 3. Apply Migrations & Seed Initial Data

```bash
npx prisma migrate deploy --schema=server/prisma/schema.prisma
SEED_DEMO_PASSWORD="ChangeMeNow!2026" npm run prisma:seed
```

### 4. Start Development Server & Run Tests

```bash
npm run dev      # Runs Express API + Vite dev middleware on http://localhost:3000
npm test         # Runs Vitest backend, API integration, and frontend component tests
npm run lint     # Runs TypeScript type-checking (tsc --noEmit)
npm run build    # Builds optimized frontend assets into dist/
```

---

## Documentation Index

- [`ARCHITECTURE.md`](./ARCHITECTURE.md) — System architecture, security boundaries, and folder responsibilities
- [`DATABASE_SCHEMA.md`](./DATABASE_SCHEMA.md) — Normalized 16-table PostgreSQL ERD summary and migration commands
- [`DEPLOYMENT.md`](./DEPLOYMENT.md) — Production deployment checklist and hosting guide
- [`DEVELOPMENT_PROGRESS.md`](./DEVELOPMENT_PROGRESS.md) — Complete 12-phase engineering log
