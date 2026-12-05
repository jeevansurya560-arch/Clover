# RoomSync (Clover) — REST API Documentation

**Authentication:** All protected endpoints require `Authorization: Bearer <JWT>`.  
**Household Scoping:** Household-scoped routes accept `x-household-id` header (or `householdId` query/body) and verify active membership, returning `403 Forbidden` on cross-household access.  
**Idempotency:** Financial write routes (`POST /api/expenses`, `POST /api/settlements`) honor the `idempotency-key` header.

---

## Authentication (`/api/auth/*`)
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `POST` | `/api/auth/register` | Public | Register account (`email`, `full_name`, `password`) -> `{ token, user, memberships, pendingInvitations }` |
| `POST` | `/api/auth/login` | Public | Verify credentials -> `{ token, user, memberships, pendingInvitations }` |
| `POST` | `/api/auth/logout` | Bearer | Revoke current JWT session (`jti`) |
| `GET` | `/api/auth/me` | Bearer | Fetch authenticated profile, active households, and pending invitations |
| `POST` | `/api/auth/demo-switch` | Non-Prod / Demo | Issue signed JWT for demo roommate (`userId`) |
| `GET` | `/api/auth/profiles` | Non-Prod / Demo | List seeded demo profiles |

## Households & Invitations (`/api/households/*`)
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/api/households` | Bearer | List user's active households |
| `POST` | `/api/households` | Bearer | Create household (`name`, `currency`) as `admin` |
| `POST` | `/api/households/join` | Bearer | Join household via `joinCode` |
| `GET` | `/api/households/current` | Member | Get household details, members, and invitations |
| `GET` | `/api/households/invitations` | Member | List household invitations |
| `POST` | `/api/households/invitations` | Admin | Create email invitation (`email`, `role`) |
| `POST` | `/api/households/invitations/accept` | Bearer | Accept invitation by `token` (verified against user email) |
| `DELETE` | `/api/households/invitations/:id` | Admin | Revoke pending invitation |
| `PATCH` | `/api/households/members/:userId/role` | Admin | Promote or demote member (`admin` / `member`) |
| `DELETE` | `/api/households/members/:userId` | Admin / Self | Remove member or leave household |

## Expenses, Balances & Settlements
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/api/expenses` | Member | List non-voided expenses (`?category=`, `?payerId=`) with shares |
| `POST` | `/api/expenses` | Member | Create expense (`equal`, `custom`, `percentage`, `weighted`) |
| `PATCH` | `/api/expenses/:id` | Payer / Admin | Update expense & recalculate splits atomically |
| `DELETE` | `/api/expenses/:id` | Payer / Admin | Soft-delete / void expense |
| `POST` | `/api/expenses/:id/void` | Payer / Admin | Alias to void expense |
| `GET` | `/api/balances` | Member | Authoritative net balances & minimal settlement plan |
| `GET` | `/api/settlements` | Member | Settlement history |
| `POST` | `/api/settlements` | Member | Record peer settlement inside locked transaction |

## Shopping Lists & Items
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/api/shopping/lists` | Member | List household shopping lists |
| `POST` | `/api/shopping/lists` | Member | Create a new shopping list |
| `GET` | `/api/shopping` | Member | List items (`?status=`, `?listId=`) |
| `POST` | `/api/shopping` | Member | Add item (`item_name`, `quantity`, `assigned_to`, `list_id`) |
| `PATCH` | `/api/shopping/:id` | Member | Update `status`, `quantity`, `item_name`, `assigned_to` |
| `DELETE` | `/api/shopping/:id` | Member | Remove shopping item |
| `POST` | `/api/shopping/:id/convert-to-expense` | Member | Atomically convert purchased item into shared expense |

## Chores & Rotations
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/api/chores` | Member | List chores with rotation metadata and recent completion history |
| `GET` | `/api/chores/history` | Member | List chore assignment & completion log |
| `POST` | `/api/chores` | Member | Create chore & initialize rotation |
| `PATCH` | `/api/chores/:id` | Member | Edit or reassign chore |
| `DELETE` | `/api/chores/:id` | Member | Delete chore |
| `POST` | `/api/chores/:id/complete` | Member | Complete chore, record history, advance rotation & due date |

## Recurring Bills & Polls
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/api/bills` | Member | List bills (auto-flagging overdue) & payment history |
| `POST` | `/api/bills` | Member | Create one-time or recurring bill (`weekly`, `monthly`, `custom`) |
| `PATCH` | `/api/bills/:id` | Member | Update bill |
| `DELETE` | `/api/bills/:id` | Member | Delete bill |
| `POST` | `/api/bills/:id/pay` | Member | Pay bill -> linked expense + payment record + next recurring bill |
| `GET` | `/api/polls` | Member | List polls (auto-closing expired) with `totalVotes` & `userVotedOptionId` |
| `POST` | `/api/polls` | Member | Create multi-option poll with optional `expires_at` |
| `POST` | `/api/polls/:id/vote` | Member | Cast vote (`409` on duplicate vote, `400` if closed/expired) |
| `POST` | `/api/polls/:id/close` | Member | Close poll |

## Activity, Notifications, Analytics & Health
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/api/activity` | Member | Chronological household activity feed (`?limit=`) |
| `GET` | `/api/notifications` | Member | User notifications & `unreadCount` (`?unreadOnly=true`) |
| `PATCH` | `/api/notifications/:id/read` | Member | Mark single notification read |
| `POST` | `/api/notifications/read-all` | Member | Mark all notifications in household read |
| `GET` | `/api/analytics` | Member | Monthly, weekly, category, member contribution, settlement & bill stats |
| `GET` | `/health` | Public | Service, PostgreSQL & Redis health telemetry |
| `GET` | `/api/health` | Public | Worker/API liveness check |
