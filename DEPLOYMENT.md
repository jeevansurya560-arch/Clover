# Clover (RoomSync) — Cloudflare & Supabase Deployment Guide

This guide documents the production deployment architecture across **Cloudflare Workers**, **Cloudflare Durable Objects**, **Cloudflare Cron Triggers**, and **Supabase PostgreSQL**.

---

## Architecture Compatibility Matrix

| Layer | Local / Docker Runtime | Cloudflare Production Runtime |
|---|---|---|
| **Frontend** | Next.js 15 (`localhost:3000`) | Static export (`apps/web/out`) served by Cloudflare Workers Static Assets (`env.ASSETS`) |
| **REST API** | Fastify 5 (`apps/api/src/server.js`) | Native Web Fetch router (`apps/api/src/worker-router.js`) inside `apps/api/src/cloudflare-worker.js` |
| **Database** | Docker PostgreSQL 16 + Prisma | Supabase PostgreSQL 16 via Transaction Pooler (`:6543`, `?sslmode=require`) |
| **Real-Time** | Socket.IO + Outbox Poller | Authenticated WebSockets via Cloudflare Durable Objects (`HouseholdRealtimeDO`) |
| **Background Jobs** | BullMQ + Redis (`apps/worker`) | Cloudflare Cron Triggers (`0 * * * *`, `0 4 * * *`) running shared job handlers |

> **Why Durable Objects & Cron Triggers replace Socket.IO & BullMQ on Workers:** Stateless Cloudflare Workers isolates cannot host long-lived Node HTTP Socket.IO servers or persistent Redis TCP BullMQ worker loops. The codebase keeps Socket.IO + BullMQ for Node/Docker deployments and uses Durable Objects + Cron Triggers on Cloudflare with identical event contracts.

---

## 1. Supabase Setup

1. Create a Supabase project and retrieve:
   - **Transaction Pooler URL** (port `6543`, `?sslmode=require`) for `DATABASE_URL`
   - `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (server-side only; never expose to frontend).
2. Apply migrations & RLS policies:
   ```bash
   DATABASE_URL="postgresql://..." npm run db:migrate
   ```
   Applies `supabase/migrations/20261122000000_init_roomsync.sql`, `20261123000000_supabase_rls.sql`, `20261205000000_complete_roomsync_schema.sql`, and `20261205000001_complete_rls.sql`.
3. Optional seed data:
   ```bash
   DATABASE_URL="postgresql://..." npm run db:seed
   ```

---

## 2. Cloudflare Secrets & Configuration

`wrangler.jsonc` configures:
- `compatibility_flags: ["nodejs_compat"]`
- `assets.directory: "./apps/web/out"` with `single-page-application` fallback
- `durable_objects`: `HOUSEHOLD_REALTIME` (`HouseholdRealtimeDO`) with SQLite storage migration `v1`
- `triggers.crons`: `0 * * * *` (hourly reminders/outbox) and `0 4 * * *` (daily sweep)
- `observability.enabled: true` and `observability.traces.enabled: true`

Set production secrets via Wrangler:
```bash
npx wrangler secret put DATABASE_URL --env production
npx wrangler secret put JWT_SECRET --env production
npx wrangler secret put SUPABASE_URL --env production
npx wrangler secret put SUPABASE_ANON_KEY --env production
npx wrangler secret put SUPABASE_SERVICE_ROLE_KEY --env production
```

---

## 3. Build, Validate & Deploy

1. Validate production config and Worker bundle:
   ```bash
   npm run build:cf
   npx wrangler deploy --dry-run --env production
   ```
2. Deploy to Cloudflare:
   ```bash
   npm run deploy:cf
   ```
3. Verify health endpoint after deployment:
   - `GET https://<worker-domain>/health` -> checks Worker, Durable Objects binding, and Assets binding.
   - `GET https://<worker-domain>/api/health` -> checks API router responsiveness.
