-- Lock down owner policies so users can read their own rows but not change
-- sensitive columns (role, Stripe IDs, pay rates, invoice status) directly
-- through the public anon key. All legitimate writes go through server
-- routes that use the service-role client after their own auth checks.
--
-- Admin policies are unchanged. Rollback: supabase/rollback/036_lock_down_owner_rls_rollback.sql

BEGIN;

-- profiles: own row read-only (role must never be user-writable)
DROP POLICY IF EXISTS "profiles: own row" ON profiles;
CREATE POLICY "profiles: own read" ON profiles
  FOR SELECT USING (auth.uid() = id);

-- parents: own row read-only (stripe_customer_id, email, etc.)
DROP POLICY IF EXISTS "parents: own row" ON parents;
CREATE POLICY "parents: own read" ON parents
  FOR SELECT USING (user_id = auth.uid());

-- tutors: own row read-only (rate tier, rate overrides, verified, active, email)
DROP POLICY IF EXISTS "tutors: own row" ON tutors;
CREATE POLICY "tutors: own read" ON tutors
  FOR SELECT USING (user_id = auth.uid());

-- invoices: tutors read their own; creation/status changes go through the API
DROP POLICY IF EXISTS "invoices: tutor" ON invoices;
CREATE POLICY "invoices: tutor read" ON invoices
  FOR SELECT USING (
    tutor_id IN (SELECT id FROM tutors WHERE user_id = auth.uid())
  );

DROP POLICY IF EXISTS "invoice_sessions: tutor own" ON invoice_sessions;
CREATE POLICY "invoice_sessions: tutor read" ON invoice_sessions
  FOR SELECT USING (
    invoice_id IN (
      SELECT id FROM invoices
      WHERE tutor_id IN (SELECT id FROM tutors WHERE user_id = auth.uid())
    )
  );

-- messages: read within own bookings; send only as yourself; no edit/delete
DROP POLICY IF EXISTS "messages: parent" ON messages;
DROP POLICY IF EXISTS "messages: tutor" ON messages;

CREATE POLICY "messages: parent read" ON messages
  FOR SELECT USING (
    booking_id IN (
      SELECT id FROM bookings
      WHERE parent_id IN (SELECT id FROM parents WHERE user_id = auth.uid())
    )
  );

CREATE POLICY "messages: parent send" ON messages
  FOR INSERT WITH CHECK (
    sender_id = auth.uid()
    AND sender_role = 'parent'
    AND booking_id IN (
      SELECT id FROM bookings
      WHERE parent_id IN (SELECT id FROM parents WHERE user_id = auth.uid())
    )
  );

CREATE POLICY "messages: tutor read" ON messages
  FOR SELECT USING (
    booking_id IN (
      SELECT id FROM bookings
      WHERE tutor_id IN (SELECT id FROM tutors WHERE user_id = auth.uid())
    )
  );

CREATE POLICY "messages: tutor send" ON messages
  FOR INSERT WITH CHECK (
    sender_id = auth.uid()
    AND sender_role = 'tutor'
    AND booking_id IN (
      SELECT id FROM bookings
      WHERE tutor_id IN (SELECT id FROM tutors WHERE user_id = auth.uid())
    )
  );

-- change requests: parents read their own; creation goes through the API
DROP POLICY IF EXISTS "scr: parent own" ON session_change_requests;
CREATE POLICY "scr: parent read" ON session_change_requests
  FOR SELECT TO authenticated
  USING (parent_id IN (SELECT id FROM parents WHERE user_id = auth.uid()));

DROP POLICY IF EXISTS "acr: parent own" ON address_change_requests;
CREATE POLICY "acr: parent read" ON address_change_requests
  FOR SELECT TO authenticated
  USING (parent_id IN (SELECT id FROM parents WHERE user_id = auth.uid()));

COMMIT;
