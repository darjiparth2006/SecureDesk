# SecureDesk — System Architecture

## Overview

SecureDesk follows a layered full-stack TypeScript architecture designed to run seamlessly inside Google AI Studio and deploy directly to Node.js 22+ and PostgreSQL production environments.

```text
Browser (React 19 + Vite + TanStack Query + React Hook Form + Zod)
        │  In-Memory Bearer JWT · Route-level React.lazy() splitting
        │  REST / JSON (/api/*)
        ▼
Express.js API Gateway (server.ts -> server/src/app.ts)
  ├── Security Headers (Helmet + Strict Referrer Policy) & Origin-Checked CORS (403 denial)
  ├── Request ID & Credential-Safe Logging (requestLogger)
  ├── Tiered Rate Limiting (apiRateLimiter 300/15m, authRateLimiter 20/15m, aiRateLimiter 30/15m)
  ├── JWT Authentication & Role Authorization (requireAuth, requireRole)
  ├── Zod Request Validation (validateQuery, validateBody, validateUuidParam)
  ├── Centralized Error Handler (errorHandler)
  └── Modular Routes -> Controllers -> Services
                                         ├── @google/genai Interactions API (gemini-helium, 25s timeout)
                                         └── Prisma ORM Client (lazy singleton)
                                                        │
                                                        ▼
                                           PostgreSQL (process.env.DATABASE_URL)
```

## Key Architectural Principles

1. **Strict Client/Server Boundary**: Database credentials (`DATABASE_URL`), signing secrets (`JWT_SECRET`), SMTP credentials, and AI keys (`GEMINI_API_KEY`) exist exclusively on the server via `process.env`.
2. **In-Memory Session Security**: Access tokens are signed with HS256 JWTs, revoked by `jti` on sign-out, and held strictly in React memory (never `localStorage` or `sessionStorage`).
3. **Honest Unconfigured Mode**: If `DATABASE_URL` is unset or invalid, `requireDatabase()` raises a structured `503 DATABASE_NOT_CONFIGURED` error instead of returning fake production records. The frontend detects this via `GET /api/db/health` and clearly displays a **DEMO DATA Preview** banner.
4. **Explicit Field Projection & Safe Exports**: Service queries use explicit Prisma `select` blocks so `passwordHash` is never returned. CSV exports neutralize spreadsheet formula prefixes (`=`, `+`, `-`, `@`, tab, CR) and emit `Cache-Control: no-store`.
5. **Credential-Safe Logging**: `server/src/utils/logger.ts` automatically redacts passwords, tokens, cookies, authorization headers, and PostgreSQL connection strings.

## Folder Responsibilities

- `server/prisma/` — 16-model PostgreSQL schema, additive SQL migrations, and idempotent seed script.
- `server/src/config/` — Zod-validated environment configuration (`env.ts`) and lazy Prisma client (`prisma.ts`).
- `server/src/middleware/` — Auth/RBAC guards, error handling, Zod validation, rate limiting, and request ID logging.
- `server/src/services/` — Domain logic for tickets, assets, employees, technicians, SLA engine, notifications, Gemini AI, reports/exports, and audit logs.
- `server/src/controllers/` — HTTP orchestration and standardized JSON envelopes.
- `server/src/routes/` — Express router registration.
- `src/components/` — Enterprise SaaS design system UI primitives, layout shell, AI panel, and domain modals.
- `src/pages/` — Lazy-loaded feature pages routed via React Router.
- `tests/` — Vitest + Supertest + React Testing Library automated test suite.
