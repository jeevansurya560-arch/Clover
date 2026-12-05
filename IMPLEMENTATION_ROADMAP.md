# RoomSync (Clover) — Implementation Roadmap

**Execution Sequence:** Incremental, verified phase-by-phase delivery.

---

## Phase 2 — Architecture & Dependency Alignment
1. Fix `scripts/lint-check.js` to exclude build artifacts (`out`, `.next`, `.open-next`, `backups`).
2. Add missing required packages cleanly without duplication:
   - Root/API: `prisma`, `@prisma/client`
   - Web: `tailwindcss`, `@tailwindcss/postcss`, `framer-motion`, `zustand`, `react-hook-form`, `@hookform/resolvers`, `zod`, `recharts`
   - Testing: `vitest`, `@testing-library/react`, `@testing-library/jest-dom`, `jsdom`, `@playwright/test`
3. Unify Fastify and Cloudflare Worker routing through shared service/domain modules so zero business logic is duplicated or out of sync.

## Phase 3 — Database (Prisma + PostgreSQL + RLS) & Security Hardening
1. Create complete `prisma/schema.prisma` covering all 17 required entities:
   - `User`, `Household`, `HouseholdMember`, `Invitation`, `Expense`, `ExpenseSplit`, `Settlement`, `RecurringBill`, `BillPayment`, `ShoppingList`, `ShoppingItem`, `Chore`, `ChoreAssignment`, `ChoreRotation`, `Poll`, `PollOption`, `PollVote`, `Activity`, `Notification`, `OutboxEvent`, `MonthlyBudget`.
2. Update `supabase/migrations/` with SQL DDL, foreign keys, check constraints, unique constraints, performance indexes, and full Supabase RLS policies.
3. Implement resilient DB adapter: detect real Postgres availability cleanly (never crash `pool.connect()` when in standalone memory-test mode; fail fast in strict production mode).
4. Implement secure password hashing (`scrypt`), JWT authentication, registration/login/logout, session persistence, strict `authenticate` & `requireHouseholdMembership` & `requireHouseholdAdmin` middleware (removing demo auto-login bypasses in production and fixing `worker-router.js` household isolation).

## Phase 4 — Core Application Modules (Backend + Frontend)
1. **Auth & Household Management:** Register, login, logout, session restore, create household, switch household, invite by email/token + join code, accept/revoke invitation, remove member, change role.
2. **Expense Management:** Create, edit, delete/void (with payer/admin authz), equal/custom/percentage splits, participant selection, category filter, breakdown view, integer paise precision.
3. **Settlement Engine:** Server-side net balance calculation, greedy transaction minimization, atomic `recordSettlement` with membership check + row locking + duplicate protection, settlement history.
4. **Recurring Bills:** Create/edit/delete recurring bills (weekly, monthly, custom days), overdue detection, mark paid -> creates expense + payment history + advances next due date + notifies household.
5. **Shopping Lists:** Multiple shared lists, add/edit quantity/remove items, assign contributors, mark purchased, convert to expense.
6. **Chore Management:** Create/edit/reassign/delete chores, deadlines, recurring rotation advancement (`chore_rotations`), completion history (`chore_assignments`).
7. **Polls & Voting:** Multi-option polls, expiration enforcement, prevent duplicate/expired votes, close poll, live percentages with accurate `totalVotes`.
8. **Activity Feed & Notifications:** Emit `Activity` + `Notification` records on all domain events; unread/read state, real-time delivery, BullMQ/Cron bill & chore reminders.
9. **Analytics & Dashboard:** Recharts visualizations (monthly spending, category breakdown, individual contributions, expenses over time, settlement summaries, bill history) + real DB-backed Dashboard.

## Phase 5 — Real-Time Engineering
1. Enforce JWT verification in Socket.IO handshake and Cloudflare `HouseholdRealtimeDO` WebSocket upgrades.
2. Enforce household membership checks before joining rooms/connecting to household DOs.
3. Emit all 13 required real-time events consistently across Socket.IO and `HouseholdRealtimeDO` with reconnect & deduplication support.

## Phase 6 — UI/UX Redesign (Dreamhouse Arcade)
1. Apply exact palette (`#173E32` Forest, `#FFF1D4` Cream, `#F27763` Coral, `#C9E9C8` Mint, `#172C25` Ink, `#F8D967` Yellow) + Space Grotesk, Manrope, Silkscreen typography.
2. Build accessible Neo-Brutalist × Ethereal × Pixel Art components, loading skeletons, empty states, error banners, confirmation dialogs, and mobile-responsive navigation.

## Phase 7, 8 & 9 — Testing, Cloudflare Deployment Verification & Documentation
1. Write & execute Vitest unit, integration, security, household isolation, concurrency, financial, socket, worker, Testing Library UI, and Playwright E2E tests.
2. Validate Next.js build, Wrangler dry-run/config, health checks, and `.env.example`.
3. Produce `README.md`, `DATABASE_SCHEMA.md`, `API_DOCUMENTATION.md`, `DEPLOYMENT.md`, `TESTING.md`, and update `ARCHITECTURE.md`.
