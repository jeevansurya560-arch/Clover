# RoomSync (Clover) — Database Schema Documentation

**Engine:** PostgreSQL 16 (Supabase / Docker)  
**ORM & Modeling:** Prisma ORM (`prisma/schema.prisma`) + Authoritative SQL Migrations (`supabase/migrations/`)  
**Financial Precision:** All monetary amounts are stored as `BIGINT` minor units (`amount_paise`, `share_paise`, `budget_paise`) where `100 paise = ₹1`.

---

## Entity Relationship Overview

```mermaid
erDiagram
    profiles ||--o{ memberships : "joins"
    households ||--o{ memberships : "has"
    households ||--o{ invitations : "sends"
    households ||--o{ expenses : "records"
    expenses ||--o{ expense_shares : "splits"
    households ||--o{ settlements : "tracks"
    households ||--o{ bills : "schedules"
    bills ||--o{ bill_payments : "logs"
    households ||--o{ shopping_lists : "organizes"
    shopping_lists ||--o{ shopping_items : "contains"
    households ||--o{ chores : "manages"
    chores ||--o{ chore_assignments : "tracks"
    chores ||--|| chore_rotations : "rotates"
    households ||--o{ polls : "runs"
    polls ||--o{ poll_options : "offers"
    polls ||--o{ poll_votes : "records"
    households ||--o{ household_events : "audits"
    households ||--o{ notifications : "notifies"
    households ||--o{ outbox_events : "emits"
```

---

## Tables Inventory

| Table | Prisma Model | Key Constraints & Indexes |
|---|---|---|
| `profiles` | `User` | `id` UUID PK, `email` UNIQUE, `password_hash` (scrypt) |
| `user_sessions` | `UserSession` | `token_jti` UNIQUE, `revoked_at` for explicit logout revocation, `user_id` FK |
| `households` | `Household` | `join_code` UNIQUE, `currency` default `INR`, `created_by` FK |
| `memberships` | `HouseholdMember` | `UNIQUE(household_id, user_id)`, `role IN ('admin','member')`, `status IN ('active','inactive')` |
| `invitations` | `Invitation` | `token` UNIQUE, `status IN ('pending','accepted','revoked','expired')`, `idx_invitations_household`, `idx_invitations_email` |
| `expenses` | `Expense` | `amount_paise > 0`, `split_type IN ('equal','custom','percentage','weighted')`, `idempotency_key` UNIQUE, `is_void`, `deleted_at`, `idx_expenses_household` |
| `expense_shares` | `ExpenseSplit` | `UNIQUE(expense_id, user_id)`, `share_paise >= 0`, `idx_expense_shares_user` |
| `settlements` | `Settlement` | `amount_paise > 0`, `CHECK (sender_id <> recipient_id)`, `idempotency_key` UNIQUE, `idx_settlements_household` |
| `bills` | `RecurringBill` | `amount_paise > 0`, `status IN ('upcoming','paid','overdue')`, `is_recurring`, `recurrence_interval`, `custom_interval_days`, `idx_bills_household` |
| `bill_payments` | `BillPayment` | `bill_id` FK, `paid_by` FK, `linked_expense_id` FK, `idx_bill_payments_household` |
| `shopping_lists` | `ShoppingList` | `household_id` FK, `created_by` FK, `idx_shopping_lists_household` |
| `shopping_items` | `ShoppingItem` | `list_id` FK, `status IN ('pending','purchased')`, `linked_expense_id` FK, `idx_shopping_household` |
| `chores` | `Chore` | `recurrence IN ('none','daily','weekly','biweekly','monthly')`, `status IN ('pending','completed')`, `idx_chores_household` |
| `chore_assignments` | `ChoreAssignment` | `chore_id` FK, `status IN ('assigned','completed','reassigned','skipped')`, `idx_chore_assignments_household` |
| `chore_rotations` | `ChoreRotation` | `chore_id` UNIQUE FK, `rotation_order` JSONB, `current_index` |
| `polls` | `Poll` | `status IN ('active','closed')`, `expires_at`, `idx_polls_household` |
| `poll_options` | `PollOption` | `poll_id` FK, `votes_count`, `idx_poll_options_poll` |
| `poll_votes` | `PollVote` | `UNIQUE(poll_id, user_id)` (DB-enforced duplicate vote prevention) |
| `household_events` | `Activity` | `idx_events_household (household_id, created_at DESC)` |
| `notifications` | `Notification` | `is_read`, `read_at`, `idx_notifications_user_read`, `idx_notifications_household` |
| `outbox_events` | `OutboxEvent` | `status IN ('pending','delivered','failed')`, `idx_outbox_pending` |
| `monthly_budgets` | `MonthlyBudget` | `UNIQUE(household_id, month)`, `budget_paise > 0` |

---

## Row-Level Security (RLS)

Enabled across all domain tables via `supabase/migrations/20261123000000_supabase_rls.sql` and `supabase/migrations/20261205000001_complete_rls.sql`. Uses `is_household_member(lookup_household_id)` (`SECURITY DEFINER STABLE`) to enforce household isolation at the PostgreSQL layer.
