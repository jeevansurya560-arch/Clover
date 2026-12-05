# RoomSync (Clover) — Testing Guide

## Test Suites

| Suite | Command | Scope |
|---|---|---|
| **Syntax Lint** | `npm run lint` | Validates ESM JavaScript syntax across all source files |
| **Financial Arithmetic** | `npm run test:finance` | Paise/rupee conversion, equal/custom/percentage/weighted splits, zero-sum balance invariant |
| **API Integration** | `npm run test:api` | Full REST API lifecycle with JWT authentication |
| **Security & Isolation** | `npm run test:security` | Unauthenticated rejections, raw UUID rejection, cross-household blocks (Fastify & Cloudflare Worker), idempotency |
| **Environment Safety** | `npm run test:config` | Production env validation (`DATABASE_URL`, `REDIS_URL`, `JWT_SECRET`) |
| **Vitest Comprehensive** | `npm run test:vitest` | Auth/logout revocation, authorization, concurrent settlements, invitations, Socket.IO room isolation, BullMQ jobs, Testing Library UI tests |
| **Playwright E2E** | `npm run test:e2e` | Full browser flow (auth -> dashboard -> add expense -> shopping -> chores -> bills/polls -> analytics -> household -> notifications -> 375px mobile viewport) |
| **Backup & Restore** | `npm run test:backup` | Requires reachable PostgreSQL instance (`DATABASE_URL`) |
| **Redis Memory Hygiene** | `npm run test:redis` | Requires reachable Redis instance (`REDIS_URL`) |

## Running Tests Locally

1. Run offline-capable unit, API, security, Socket.IO, worker, and UI tests:
   ```bash
   npm run lint
   npm run test:finance
   npm run test:api
   npm run test:security
   npm run test:config
   npm run test:vitest
   ```
2. Build static assets and run Playwright E2E tests:
   ```bash
   npm run build --workspace=apps/web
   npm run test:e2e
   ```
3. With Docker PostgreSQL & Redis running (`npm run docker:up`):
   ```bash
   npm run test:backup
   npm run test:redis
   ```
