# SecureDesk — Production Deployment Guide

This guide describes how to deploy **SecureDesk** with a managed PostgreSQL database and Node.js 22+ web server.

---

## 1. Prerequisites

- **Node.js**: `v22.x` or newer (runs `server.ts` directly via native TypeScript type stripping)
- **PostgreSQL**: Version `15+` or `16+` (Cloud SQL, Neon, Supabase, Railway, RDS, or self-hosted)
- **Google Gemini API Key**: Required for server-side AI Ticket Assistant routes (`/api/ai/*`)

---

## 2. Required Production Environment Variables

Configure these variables in your hosting platform's secret manager (never commit `.env` files):

| Variable | Required | Description |
| :--- | :--- | :--- |
| `NODE_ENV` | Yes | Set to `production` |
| `PORT` | Yes | HTTP port (`3000` default) |
| `APP_URL` | Yes | Public HTTPS origin of the deployed app (e.g., `https://securedesk.example.com`) |
| `CORS_ORIGIN` | Optional | Additional allowed origin if frontend/API domains differ |
| `DATABASE_URL` | Yes | PostgreSQL connection URL (`postgresql://...`) |
| `JWT_SECRET` | Yes | Random secret at least 32 characters long (`openssl rand -hex 32`) |
| `GEMINI_API_KEY` | Yes | Server-side Gemini API key (never prefixed with `VITE_`) |
| `SEED_DEMO_PASSWORD` | Seed only | Minimum 10 characters; only required when running `npm run prisma:seed` |

---

## 3. Build, Migrate & Start Commands

1. **Install dependencies & generate Prisma Client**:
   ```bash
   npm ci
   npm run prisma:generate
   ```

2. **Deploy database migrations** (run once per release against production `DATABASE_URL`):
   ```bash
   npx prisma migrate deploy --schema=server/prisma/schema.prisma
   ```

3. **(Optional first-time setup) Seed initial organization & accounts**:
   ```bash
   SEED_DEMO_PASSWORD="YourStrongInitialPassword!1" npm run prisma:seed
   ```
   > Rotate seeded account passwords immediately after first login.

4. **Build frontend production bundle**:
   ```bash
   npm run build
   ```

5. **Start the production server**:
   ```bash
   npm start
   ```
   `npm start` executes `node server.ts`, serving the compiled SPA from `dist/` and all REST endpoints under `/api/*` on `PORT`.

---

## 4. Health & Readiness Checks

- **Liveness / Environment Check**: `GET /api/health`
  - Verifies Express API availability and indicates whether `databaseConfigured`, `aiConfigured`, and `jwtSecretConfigured` are active.
- **Database Readiness Check**: `GET /api/db/health`
  - Runs `SELECT 1` via Prisma and reports PostgreSQL connection latency (`200` when healthy, `503` when misconfigured/unreachable).

---

## 5. Production Security Checklist

- Ensure `JWT_SECRET` is set (`>= 32` characters) so active user sessions remain valid across container restarts.
- Restrict `APP_URL` / `CORS_ORIGIN` to your exact HTTPS domain; untrusted origins receive `403 CORS_ORIGIN_DENIED`.
- Serve behind TLS termination (Cloud Run, Railway, Render, Fly.io, or Nginx reverse proxy). `server/src/app.ts` enables `trust proxy = 1` so rate limiting and audit IP logging work accurately behind load balancers.
