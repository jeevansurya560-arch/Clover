# RoomSync (Clover) — System Architecture

**Version:** 2.0 (Target Production Architecture)  
**Design Identity:** Dreamhouse Arcade (Neo-Brutalism × Ethereal Design × Pixel Art)  

---

## 1. Monorepo Architecture

```text
RoomSync/
├── apps/
│   ├── web/            # Next.js 15 (App Router, JS/JSX, Tailwind, shadcn-style UI, Zustand, TanStack Query, RHF+Zod, Recharts, Framer Motion)
│   ├── api/            # Node.js + Fastify 5 REST API, Socket.IO gateway, Prisma ORM, Cloudflare Worker + Durable Object runtime
│   └── worker/         # BullMQ + Redis background job scheduler & processor (reminders, recurring bills, chore rotation, outbox sweep)
├── packages/
│   └── shared/         # Pure JS domain constants, integer minor-unit (paise) finance engine, Zod schemas, shared validators
├── prisma/             # Authoritative Prisma schema & SQL migrations (synchronized with Supabase PostgreSQL)
├── supabase/           # Supabase SQL migrations & RLS policies
└── tests/              # Vitest unit/integration/security/socket/worker suites + Playwright E2E
```

---

## 2. Runtime Compatibility Matrix (Local vs Cloudflare Deployment)

Because Next.js, Fastify, Socket.IO, BullMQ, and Redis have distinct runtime constraints on Cloudflare Workers, the architecture cleanly separates **portable domain/data logic** from **runtime adapters**:

| Capability | Node.js / Docker / VPS Runtime | Cloudflare Workers Deployment |
|---|---|---|
| **Frontend (`apps/web`)** | Next.js 15 (`next dev` / `next start`) | Next.js static export (`apps/web/out`) served via Cloudflare Workers Static Assets (`env.ASSETS`) with SPA fallback |
| **REST API (`apps/api`)** | Fastify 5 HTTP server (`apps/api/src/server.js`) | Native Web Fetch router (`apps/api/src/worker-router.js`) invoking the exact same shared service & validation modules |
| **Database & ORM** | PostgreSQL 16 via `pg` Pool + Prisma Client (`@prisma/client`) | Supabase PostgreSQL 16 via Transaction Pooler (`:6543`) / `@prisma/client` with `nodejs_compat` or `pg` TCP/SSL |
| **Real-Time Events** | Socket.IO server (`apps/api/src/realtime/socket.js`) + PostgreSQL Transactional Outbox | Cloudflare Durable Objects (`HouseholdRealtimeDO`) WebSockets per household room, authenticated via JWT |
| **Background Jobs** | BullMQ + Redis (`apps/worker/src/worker.js`) with `noeviction` memory safety | Cloudflare Cron Triggers (`wrangler.jsonc` `triggers.crons`) executing the shared job handlers |

> **Why no incompatible services are forced onto Cloudflare:** Socket.IO's HTTP long-polling/Node server assumptions and BullMQ's persistent Redis TCP worker loop do not run natively inside stateless Cloudflare Workers isolates. Therefore, shared business logic lives in `apps/api/src/services/` and `packages/shared/`, while Socket.IO + BullMQ power the Node/Docker stack and Durable Objects + Cron Triggers power the Cloudflare Workers stack with identical event contracts.

---

## 3. Data & Security Boundaries

1. **Zero Client Financial Authority:** All monetary values are stored and calculated server-side in integer minor units (`paise`, `BIGINT`). Frontend previews are informational only.
2. **Database Transactions & Concurrency:** Expense creation/edits, bill payments, shopping-to-expense conversions, poll votes, and settlements run inside atomic SQL transactions (`BEGIN ... COMMIT`). Settlements acquire row-level locks (`FOR UPDATE`) on household/member state to prevent concurrent double-settlement anomalies.
3. **Idempotency:** `idempotency_key` unique constraints prevent duplicate financial mutations across retries and concurrent requests.
4. **Strict Authentication & Household Isolation:**
   - Passwords hashed with Node `crypto.scrypt` + per-user random salt (`timingSafeEqual` verification).
   - Signed JWT access tokens (`Authorization: Bearer <jwt>`) verified on every protected HTTP route, Socket.IO handshake, and Durable Object WebSocket upgrade.
   - `requireHouseholdMembership` verifies active `household_members` status on every household-scoped request; role-based checks (`admin` vs `member`) protect destructive/admin actions.
   - Supabase `SUPABASE_SERVICE_ROLE_KEY` is strictly server-side; never exposed in `NEXT_PUBLIC_*` variables or client bundles.
   - PostgreSQL Row-Level Security (RLS) enforces database-level household isolation for Supabase client access.

---

## 4. Transactional Outbox & Real-Time Flow

```mermaid
flowchart LR
    Client["Web Client (Next.js)"] -->|REST + JWT + Idempotency Key| API["Fastify / Worker API"]
    API -->|Single ACID Transaction| DB["PostgreSQL (Domain + Activities + Notifications + Outbox)"]
    DB -->|Outbox Poller / Worker| RT["Socket.IO Room / Durable Object"]
    RT -->|Authenticated Event| Peers["Connected Household Clients"]
    Peers -->|Invalidate Query Cache| Client
```

Required real-time events broadcast exclusively to authenticated members of `household:<householdId>`:
- `expense:created`, `expense:updated`, `expense:deleted`
- `settlement:completed`
- `bill:updated`
- `shopping:item-added`, `shopping:item-updated`
- `chore:assigned`, `chore:completed`
- `poll:created`, `poll:voted`
- `notification:created`
- `household:member-joined`
