# Clover (RoomSync)

> **One household. Shared ledger, chores, shopping, bills, and decisions synchronized in real time.**

Clover is a production-structured, multi-tenant household collaboration platform built with Next.js 15, Fastify 5, Socket.IO, Prisma ORM, Supabase PostgreSQL, BullMQ/Redis, and Cloudflare Workers + Durable Objects.

---

## Visual Identity: Dreamhouse Arcade

- **Language:** Neo-Brutalism × Ethereal Design × Pixel Art
- **Color Tokens:**
  - Forest `#173E32`
  - Cream `#FFF1D4`
  - Coral `#F27763`
  - Mint `#C9E9C8`
  - Ink `#172C25`
  - Yellow `#F8D967`
- **Typography:** `Space Grotesk` (headings), `Manrope` (UI & tables), `Silkscreen` (selective pixel tags)

---

## Main Features

- **Authentication & Household Isolation:** Scrypt password hashing, signed JWT sessions with revocation (`user_sessions`), email invitations, join-code onboarding, multi-household switching, and admin/member role controls.
- **Expenses & Minor-Unit Splitting:** Create, edit, and void/delete expenses with equal, custom, and percentage splits calculated in integer paise (`100 paise = ₹1`) with deterministic remainder distribution.
- **Minimal Settlement Engine:** Server-side net balance calculation ($\text{net} = \text{paid} - \text{shares} + \text{sent} - \text{received}$), greedy debt simplification, household row-locked settlement transactions, and idempotency keys.
- **Recurring Bills & Payment History:** Weekly, monthly, and custom-day recurring schedules, automatic overdue detection, one-click bill payment creating a linked expense and advancing the next bill occurrence.
- **Shared Shopping Lists:** Multiple lists, contributor assignment, quantity editing, status toggling, and one-click conversion to a shared expense.
- **Chore Management & Rotations:** Deadlines, recurring chore rotations (`chore_rotations`), reassignment, and persistent completion history (`chore_assignments`).
- **Polls & Activity Feed:** Multi-option household polls with expiration enforcement, duplicate vote prevention, and full chronological activity trail.
- **In-App Notifications & Reminders:** Real-time notifications, unread badge & drawer, and automated bill/chore reminder workers (BullMQ locally, Cron Triggers on Cloudflare).
- **Analytics:** Recharts visualizations for monthly spending, category distribution, individual paid vs. fair share contributions, 8-week spend trend, settlement summaries, and bill history.

---

## Architecture & Technology Stack

- **Frontend (`apps/web`):** Next.js 15 (App Router, JS/JSX, static export), Tailwind CSS v4, Framer Motion, Zustand, TanStack Query, React Hook Form + Zod, Recharts, Socket.IO Client / WebSocket Adapter.
- **Backend (`apps/api`):** Node.js, Fastify 5, Socket.IO, Transactional Outbox Dispatcher, Cloudflare Worker Fetch Router (`worker-router.js`), Cloudflare Durable Objects (`HouseholdRealtimeDO`).
- **Worker (`apps/worker`):** BullMQ + Redis (`noeviction` queue hygiene) for recurring bills, chore reminders, outbox sweeping, and DB backups.
- **Shared (`packages/shared`):** Integer paise arithmetic, Zod validation schemas, event constants.
- **Database (`prisma/`, `supabase/`):** PostgreSQL 16, Prisma ORM (`prisma/schema.prisma`), SQL migrations, and Supabase Row-Level Security (RLS).

See [ARCHITECTURE.md](ARCHITECTURE.md), [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md), and [API_DOCUMENTATION.md](API_DOCUMENTATION.md) for full technical specifications.

---

## Setup & Running Locally

1. **Install dependencies:**
   ```bash
   npm install
   ```
2. **Configure environment:**
   ```bash
   cp .env.example .env
   ```
   Set `DATABASE_URL`, `REDIS_URL`, and `JWT_SECRET` (minimum 32 characters in production).
3. **Start local PostgreSQL & Redis (optional if using external Supabase/Redis):**
   ```bash
   npm run docker:up
   npm run db:migrate
   npm run db:seed
   ```
4. **Run development servers:**
   ```bash
   npm run dev
   ```
   - API + Socket.IO: `http://localhost:4000`
   - Next.js Web App: `http://localhost:3000`
   - Background Worker: `npm run dev:worker`

---

## Testing & Deployment

- **Lint & Build:** `npm run lint` and `npm run build`
- **All Test Suites:** See [TESTING.md](TESTING.md) (`npm run test:vitest`, `npm run test:e2e`, `npm run test:finance`, `npm run test:api`, `npm run test:security`, `npm run test:config`).
- **Cloudflare Deployment:** See [DEPLOYMENT.md](DEPLOYMENT.md) (`npm run deploy:cf`).

---

## Future Improvements

- Push / email delivery adapters (Resend / Web Push) paired with the existing `notifications` table and BullMQ/Cron pipeline.
- Receipt photo attachment uploads via Cloudflare R2 presigned URLs.
- Multi-currency conversion snapshots per household.
