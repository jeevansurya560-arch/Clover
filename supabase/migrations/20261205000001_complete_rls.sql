-- RoomSync Complete Row-Level Security (RLS) Policies for Expanded Entities

-- Invitations RLS
ALTER TABLE invitations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Members can view household invitations or invitations for their email"
  ON invitations FOR SELECT
  TO authenticated
  USING (
    is_household_member(household_id) OR
    LOWER(email) = LOWER(COALESCE(auth.jwt() ->> 'email', ''))
  );

CREATE POLICY "Household admins can manage invitations"
  ON invitations FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM memberships
      WHERE memberships.household_id = invitations.household_id
        AND memberships.user_id = auth.uid()
        AND memberships.role = 'admin'
        AND memberships.status = 'active'
    )
  );

-- Shopping Lists RLS
ALTER TABLE shopping_lists ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Household members can view shopping lists"
  ON shopping_lists FOR SELECT
  TO authenticated
  USING (is_household_member(household_id));

CREATE POLICY "Household members can manage shopping lists"
  ON shopping_lists FOR ALL
  TO authenticated
  USING (is_household_member(household_id))
  WITH CHECK (is_household_member(household_id));

-- Bill Payments RLS
ALTER TABLE bill_payments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Household members can view bill payments"
  ON bill_payments FOR SELECT
  TO authenticated
  USING (is_household_member(household_id));

CREATE POLICY "Household members can record bill payments"
  ON bill_payments FOR INSERT
  TO authenticated
  WITH CHECK (is_household_member(household_id));

-- Chore Assignments RLS
ALTER TABLE chore_assignments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Household members can view chore assignments"
  ON chore_assignments FOR SELECT
  TO authenticated
  USING (is_household_member(household_id));

CREATE POLICY "Household members can manage chore assignments"
  ON chore_assignments FOR ALL
  TO authenticated
  USING (is_household_member(household_id))
  WITH CHECK (is_household_member(household_id));

-- Notifications RLS
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own notifications"
  ON notifications FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id AND is_household_member(household_id));

CREATE POLICY "Users can mark their own notifications read"
  ON notifications FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Monthly Budgets RLS
ALTER TABLE monthly_budgets ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Household members can view monthly budgets"
  ON monthly_budgets FOR SELECT
  TO authenticated
  USING (is_household_member(household_id));

CREATE POLICY "Household admins can manage monthly budgets"
  ON monthly_budgets FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM memberships
      WHERE memberships.household_id = monthly_budgets.household_id
        AND memberships.user_id = auth.uid()
        AND memberships.role = 'admin'
        AND memberships.status = 'active'
    )
  );

-- User Sessions RLS
ALTER TABLE user_sessions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage their own sessions"
  ON user_sessions FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);
