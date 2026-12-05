-- RoomSync Complete Relational Schema Expansion
-- Adds auth password_hash, user_sessions, shopping_lists, chore_assignments,
-- bill_payments, notifications, and additional constraints/indexes.

-- 1. Profiles auth enhancement
ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS password_hash TEXT;

-- 2. User Sessions (for explicit logout / token revocation)
CREATE TABLE IF NOT EXISTS user_sessions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  token_jti TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_user_sessions_user ON user_sessions(user_id);

-- 3. Invitations enhancements
ALTER TABLE invitations
  ADD COLUMN IF NOT EXISTS accepted_at TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS idx_invitations_household ON invitations(household_id, status);
CREATE INDEX IF NOT EXISTS idx_invitations_email ON invitations(email, status);

-- 4. Expenses soft-delete tracking
ALTER TABLE expenses
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

-- 5. Bills custom recurrence + payment history
ALTER TABLE bills
  ADD COLUMN IF NOT EXISTS custom_interval_days INT,
  ADD COLUMN IF NOT EXISTS last_paid_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS bill_payments (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  household_id UUID NOT NULL REFERENCES households(id) ON DELETE CASCADE,
  bill_id UUID NOT NULL REFERENCES bills(id) ON DELETE CASCADE,
  paid_by UUID NOT NULL REFERENCES profiles(id),
  amount_paise BIGINT NOT NULL CHECK (amount_paise > 0),
  linked_expense_id UUID REFERENCES expenses(id) ON DELETE SET NULL,
  paid_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_bill_payments_household ON bill_payments(household_id, paid_at DESC);
CREATE INDEX IF NOT EXISTS idx_bill_payments_bill ON bill_payments(bill_id);

-- 6. Shopping Lists
CREATE TABLE IF NOT EXISTS shopping_lists (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  household_id UUID NOT NULL REFERENCES households(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  created_by UUID NOT NULL REFERENCES profiles(id),
  is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_shopping_lists_household ON shopping_lists(household_id);

ALTER TABLE shopping_items
  ADD COLUMN IF NOT EXISTS list_id UUID REFERENCES shopping_lists(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_shopping_items_list ON shopping_items(list_id);

-- 7. Chore Assignments & Completion History
CREATE TABLE IF NOT EXISTS chore_assignments (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  household_id UUID NOT NULL REFERENCES households(id) ON DELETE CASCADE,
  chore_id UUID NOT NULL REFERENCES chores(id) ON DELETE CASCADE,
  assigned_to UUID REFERENCES profiles(id) ON DELETE SET NULL,
  completed_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'assigned' CHECK (status IN ('assigned', 'completed', 'reassigned', 'skipped')),
  due_date TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_chore_assignments_household ON chore_assignments(household_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_chore_assignments_chore ON chore_assignments(chore_id);

-- 8. Notifications
CREATE TABLE IF NOT EXISTS notifications (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  household_id UUID NOT NULL REFERENCES households(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  entity_type TEXT,
  entity_id TEXT,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_notifications_user_read ON notifications(user_id, is_read, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_household ON notifications(household_id, created_at DESC);

-- 9. Poll options & polls indexes
CREATE INDEX IF NOT EXISTS idx_polls_household ON polls(household_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_poll_options_poll ON poll_options(poll_id);
