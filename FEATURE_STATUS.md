# RoomSync (Clover) — Feature Status Matrix

**Audit Date:** 2026-12-05  
**Classification Legend:**
- **Complete & Working**: Implemented end-to-end, backed by persistent state, verified.
- **Partially Implemented**: Core exists but missing required sub-features, validation, authorization, or DB/UI wiring.
- **Broken**: Implemented with bugs causing runtime failures, data corruption, or security bypass.
- **Missing**: Not yet implemented.
- **Requires Testing**: Needs unit, integration, security, and/or E2E test coverage.

---

| Module / Feature | Status | Detailed Gap & Findings |
|---|---|---|
| **A. Authentication & Session Management** | **Broken / Missing** | Only `demo-switch` exists; `auth.js` falls back to demo user and accepts raw UUIDs. Missing registration, password login, logout, persistent sessions, auth UI. |
| **A. Household Management & Invitations** | **Partially Implemented** | `createHousehold` & `joinHousehold` APIs exist (DB fail crashes them). Missing invitations API/UI, remove member, role updates, household switcher UI, settings page. |
| **B. Dashboard** | **Partially Implemented** | Wired to API queries, but polls/weekly chart data contracts are mismatched; missing notifications widget, individual balance summary, loading skeletons, error states. |
| **C. Expense Management** | **Partially Implemented** | `createExpense` + `voidExpense` + `calculateSplit` (equal/custom/percentage/weighted) exist. Missing edit expense, delete expense with authz, percentage UI, custom inputs UI, participant selector, category filter, breakdown modal. |
| **D. Settlement Engine** | **Partially Implemented** | `calculateBalances` & greedy `calculateSettlementSuggestions` work in `packages/shared`. Missing sender/recipient membership validation, concurrent transaction locking, duplicate-settlement protection beyond idempotency key, full UI settle flow. |
| **E. Recurring Bills** | **Partially Implemented** | List/create/pay bill exist, but `payBill` doesn't advance recurring bills, overdue status isn't computed/updated, custom/weekly schedules aren't processed, no edit/delete UI. |
| **F. Shopping Lists** | **Partially Implemented** | Single flat list (`shopping_items`) with add/toggle/convert-to-expense. Missing `ShoppingLists` grouping, edit quantity, delete item, list switcher. |
| **G. Chore Management** | **Partially Implemented** | List/create/complete exist. Missing rotation advancement on completion, recurring rescheduling, reassign/edit/delete chore, completion history (`chore_assignments`), dynamic rotation UI. |
| **H. Polls & Voting** | **Broken / Partially Implemented** | Create/vote exist, but `totalVotes` missing (`NaN%`), `user_has_voted` mismatch on Dashboard, poll expiration not enforced, closing polls missing, >2 options UI missing. |
| **I. Activity Feed** | **Partially Implemented** | `household_events` table & feed exist, but only expense/settlement log events; bills, chores, shopping, polls, and membership changes do not record activity events. |
| **J. Analytics** | **Broken / Partially Implemented** | `weeklyBreakdown` format mismatch (`number[]` vs objects). Missing Recharts visualizations, monthly spending, individual contribution, settlement summary, bill history. |
| **K. Notifications** | **Missing** | No `notifications` table, no API routes, no real-time `notification:created` event, no notification UI, no BullMQ/Cron bill & chore reminders. |
| **Real-Time (Socket.IO & Durable Objects)** | **Broken / Partially Implemented** | Socket.IO + Outbox + CF DO exist, but lack strict JWT auth, DO room authorization, reconnect re-auth, full event coverage, and CF DO camelCase/snake_case alignment. |
| **Database & Prisma ORM** | **Partially Implemented** | Raw `pg` + 2 SQL migrations exist; Prisma ORM missing; missing tables (`notifications`, `shopping_lists`, `chore_assignments`, `bill_payments`); `pool.connect()` crashes when DB unreachable. |
| **UI/UX Design System (Dreamhouse Arcade)** | **Partially Implemented** | Uses older Lavender/Pink palette instead of specified Forest/Cream/Coral/Mint/Ink/Yellow palette; missing Tailwind, shadcn primitives, Framer Motion, Recharts, RHF+Zod, skeletons, error/empty states. |
| **Testing & QA** | **Broken / Incomplete** | Finance & config tests pass; API & security tests fail on unreachable DB; Redis/backup tests unverified without services; missing Vitest, Testing Library, Socket, Worker, and Playwright E2E tests. |
| **Cloudflare Deployment Config** | **Partially Implemented** | `wrangler.jsonc`, `cloudflare-worker.js`, `HouseholdRealtimeDO` exist, but `worker-router.js` has household isolation bypass and outbox event format mismatch. |
