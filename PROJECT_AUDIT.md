# RoomSync (Clover) — Project Audit

**Audit Date:** 2026-12-05  
**Repository:** `c:\Users\user\Desktop\RoomSync`  
**Phase:** Phase 0 & Phase 1 Reverse Engineering  

---

## 1. Phase 0 — Command & Skill Discovery

- **Custom Slash Commands Checked:** `/REA`, `/Agent-reach`, `/SD`, `/DESIGN`, `/DEV`, `/JUDGE`, `/DESTROY`, `/HUMANIZE`.
  - **Result:** None of these slash-command workflow files are installed in `.gemini`, `.agents`, or project-local workflow folders.
  - **Execution Approach:** All equivalent engineering rigor (reverse engineering, architecture validation, UI/UX design craft, full-stack implementation, adversarial testing, and documentation) is executed directly using verified tools and installed skills (`ponytail`, `ux-design-principles`, `frontend-design`, `unslop`, `react-best-practices`, `systematic-debugging`, `test-driven-development`, `verification-before-completion`).

---

## 2. Repository Structure & Technology Stack

Monorepo managed via **npm workspaces** (`packages/*`, `apps/*`):

| Workspace / Directory | Role | Current Stack |
|---|---|---|
| `packages/shared` | Shared constants, integer paise arithmetic, validation | Pure ESM JS (`calculateSplit`, `calculateBalances`, `calculateSettlementSuggestions`) |
| `apps/api` | REST API, Socket.IO server, Cloudflare Worker entrypoint & Durable Object | Node.js, Fastify 5, `pg`, `socket.io`, `jsonwebtoken`, `ioredis`, `@supabase/supabase-js` |
| `apps/web` | Frontend SPA/static export (`output: 'export'`) | Next.js 15 (`react` 19), TanStack Query v5, `lucide-react`, `socket.io-client`, custom CSS variables |
| `apps/worker` | Background job processor | Node.js, BullMQ v5, `ioredis`, `pg` |
| `supabase/` | SQL migrations & demo seed data | PostgreSQL 16 + RLS policies |
| `tests/` | Automated test suites | `node:test` + `node:assert` |
| `scripts/` | Dev runner, lint check, test runner, DB migrate/seed/backup/restore, keepalive | Node.js ESM scripts |

---

## 3. Baseline Verification Results (Pre-Implementation)

1. **`npm run lint` (`scripts/lint-check.js`)**: Scans all `.js` files with `node --check`, but does **not** exclude `apps/web/out` (build output), causing long runs when `out/` exists.
2. **`npm run build --workspace=apps/web`**: Compiles Next.js 15 static export (`apps/web/out`).
3. **`tests/financial/finance.test.js`**: 6/6 tests pass (paise conversions, equal/custom/percentage/weighted splits, balance zero-sum invariant).
4. **`tests/config/env.test.js`**: 7/7 tests pass (env validation rules).
5. **`tests/integration/api.test.js`**: **FAILS** on mutations (`POST /api/expenses`, `POST /api/settlements`, `POST /api/shopping`, `POST /api/bills/:id/pay`, `POST /api/polls/:id/vote`). Root cause: `.env` points `DATABASE_URL` to an unreachable host (`ENOTFOUND db.uppnvaogkumnryxinmvh.supabase.co`), and `repository.js` checks `if (pool)` rather than whether PostgreSQL is actually reachable/healthy—causing `pool.connect()` inside transactional methods to throw `ENOTFOUND` while `queryDb()` silently falls back to `memoryStore`.
6. **`tests/security/security.test.js`**: **FAILS** in setup (`repository.createHousehold` throws `ENOTFOUND` on `pool.connect()`).
7. **Local Docker/Postgres/Redis**: Docker daemon is not running locally during baseline check.

---

## 4. Critical Architectural, Security & Functional Defects Found

### A. Security & Authentication Vulnerabilities (Critical)
1. **Authentication Bypass (`apps/api/src/middleware/auth.js` & `apps/api/src/worker-router.js`)**:
   - Unauthenticated requests fall back to hardcoded demo user `00000000-0000-0000-0000-000000000003`.
   - `Authorization: Bearer <token>` falls back to treating an invalid JWT as a raw `userId` (`repository.getProfile(token)`).
   - `x-user-id` header is trusted unconditionally without verifying a signed JWT or session.
   - No real user registration, password hashing, login, logout, or session persistence exists.
2. **Cloudflare Worker Household Isolation Bypass (`apps/api/src/worker-router.js`)**:
   - `resolveHousehold()` resolves `membership = memberships.find(...)`, but **never rejects** when `!membership` if a `householdId` was explicitly passed via header/query/body. Any user can access or mutate any other household's data on the Worker runtime.
3. **WebSocket / Socket.IO Auth Gaps (`apps/api/src/realtime/socket.js`, `cloudflare-do.js`)**:
   - `socket.js` falls back to the demo user and trusts raw `userId` in `handshake.auth` without JWT verification.
   - `cloudflare-do.js` accepts any WebSocket upgrade without validating JWT or verifying household membership.
4. **Hardcoded Supabase Project URL (`apps/api/src/database/supabase-client.js`)**:
   - Line 10 hardcodes `https://uppnvaogkumnryxinmvh.supabase.co` instead of reading strictly from environment variables.

### B. Database & Schema Gaps
1. **No Prisma ORM**: Schema and migrations exist only as raw SQL (`supabase/migrations/*.sql`); Prisma schema, client, and migrations are absent.
2. **Missing Required Entities**:
   - `notifications` table (Notifications feature is completely missing).
   - `shopping_lists` table (only flat `shopping_items` exist).
   - `chore_assignments` / chore completion history table (only single `assigned_to` + `chore_rotations`).
   - `recurring_bills` / `bill_payments` separation & overdue tracking.
   - User authentication fields (`password_hash`) and `sessions` / refresh token tracking.
3. **Unused Existing Table**: `invitations` exists in SQL, but has no repository methods, no API endpoints, no RLS policies, and no UI.
4. **Incomplete RLS**: `supabase/migrations/20261123000000_supabase_rls.sql` omits `invitations`, `monthly_budgets`, `notifications`, `shopping_lists`, `chore_assignments`, and `bill_payments`.

### C. Backend Functional & Contract Bugs
1. **Broken In-Memory / DB Fallback Split**: `queryDb()` catches DB errors and falls back to `memoryStore`, whereas transactional methods (`createHousehold`, `createExpense`, `recordSettlement`, `payBill`, `votePoll`) call `pool.connect()` directly and crash when DB is unreachable.
2. **Worker vs Fastify Drift**: `worker-router.js` duplicates route logic instead of sharing a single service/router layer, and has bugs (e.g., `getPolls(householdId)` doesn't pass `user.id`).
3. **CF Worker Outbox Payload Mismatch**: `cloudflare-worker.js` sends raw DB row `{ event_type, household_id, payload, id, created_at }` to `HouseholdRealtimeDO`, which reads `body.eventType` / `body.householdId` (camelCase), resulting in `type: undefined` on broadcasts.
4. **Analytics Shape Mismatch**: `repository.getAnalytics()` returns `weeklyBreakdown` as `number[]`, whereas `DashboardView.jsx` and `AnalyticsView.jsx` expect `{ weekStart, amountPaise, count }[]`. Missing monthly spending, individual contributions, settlement summaries, and bill history aggregations.
5. **Polls Missing `totalVotes`**: `repository.getPolls()` omits `totalVotes`, causing `NaN%` in `BillsPollsActivityView.jsx`. `DashboardView.jsx` checks `p.user_has_voted` instead of `p.userVotedOptionId`.
6. **Missing CRUD Endpoints**:
   - No `PATCH/PUT /api/expenses/:id` (edit expense) or `DELETE /api/expenses/:id`.
   - No `PATCH/DELETE` for chores (edit, reassign, delete) or bills (edit, delete, mark overdue).
   - No `ShoppingLists` CRUD or `DELETE/PATCH` quantity for shopping items.
   - No `Invitations` create/accept/revoke/list, member removal, role updates, or household switching UI.
   - No `Notifications` list/mark-read/mark-all-read endpoints.
7. **Incomplete Financial & Operational Behavior**:
   - `voidExpense` and `deleteExpense` don't check payer/admin role authorization in `repository.js`.
   - `recordSettlement` doesn't validate membership of sender/recipient or reject duplicate/concurrent over-settlements inside a row-locked transaction (`SELECT ... FOR UPDATE` / serializable isolation).
   - `completeChore` does not advance `chore_rotations` or schedule next occurrence for recurring chores.
   - `payBill` does not generate the next recurring bill occurrence when `is_recurring = true`.
   - `apps/worker/src/worker.js` job handlers (`reconcile-recurring-bills`, `rotate-recurring-chores`, `outbox-sweeper`) are stubs returning `count: 0`.

### D. Frontend UI/UX & Library Gaps
1. **Design Palette Drift**: Current `globals.css` uses Lavender/Pink/Plum (`#F5F0FF`, `#FF9FBF`, `#30263E`) instead of the specified **Dreamhouse Arcade** palette (`#173E32` Forest, `#FFF1D4` Cream, `#F27763` Coral, `#C9E9C8` Mint, `#172C25` Ink, `#F8D967` Yellow).
2. **Missing Required Libraries**: Tailwind CSS, shadcn/ui-pattern primitives, Framer Motion, Zustand, React Hook Form, Zod, Recharts are not yet installed/integrated in `apps/web`.
3. **Socket Singleton Bug (`apps/web/lib/context.jsx` & `socket.js`)**: `getSocket()` caches a single socket instance forever, so switching users or logging in/out does not re-authenticate the socket connection. Cleanup in `context.jsx` doesn't unregister all listeners.
4. **Missing Views & Flows**:
   - Auth screens (Register, Login, Logout).
   - Household switcher, create/join household modal, invitation management, member & role management.
   - Notification center (bell icon + unread count + drawer/dropdown + mark read).
   - Edit/delete expenses, percentage split UI, participant selection, custom split inputs, expense detail modal, category filter.
   - Recharts charts in `AnalyticsView.jsx`.
   - `MasterBoardView.jsx` contains hardcoded static arrays (lines 311, 333, 448, 504-508, 639-644, 743-746) and is currently unlinked in Sidebar.
   - `settings` tab in `app/page.jsx` renders `<DashboardView />` instead of a real Household Settings / Members / Invitations view.
   - Loading skeletons, error banners with retry, and confirmation dialogs for destructive actions are largely missing.
