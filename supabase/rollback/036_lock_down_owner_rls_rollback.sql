-- Emergency rollback for 036_lock_down_owner_rls.sql.
-- Restores the original owner policies exactly as they were in 001, 003, 009, 024 and 025.
-- The app code from the same PR works under either set of policies.

BEGIN;

DROP POLICY IF EXISTS "profiles: own read" ON profiles;
CREATE POLICY "profiles: own row" ON profiles
  FOR ALL USING (auth.uid() = id);

DROP POLICY IF EXISTS "parents: own read" ON parents;
CREATE POLICY "parents: own row" ON parents
  FOR ALL USING (user_id = auth.uid());

DROP POLICY IF EXISTS "tutors: own read" ON tutors;
CREATE POLICY "tutors: own row" ON tutors
  FOR ALL USING (user_id = auth.uid());

DROP POLICY IF EXISTS "invoices: tutor read" ON invoices;
CREATE POLICY "invoices: tutor" ON invoices
  FOR ALL USING (
    tutor_id IN (SELECT id FROM tutors WHERE user_id = auth.uid())
  );

DROP POLICY IF EXISTS "invoice_sessions: tutor read" ON invoice_sessions;
CREATE POLICY "invoice_sessions: tutor own" ON invoice_sessions FOR ALL
  USING (invoice_id IN (
    SELECT id FROM invoices
    WHERE tutor_id IN (SELECT id FROM tutors WHERE user_id = auth.uid())
  ));

DROP POLICY IF EXISTS "messages: parent read" ON messages;
DROP POLICY IF EXISTS "messages: parent send" ON messages;
DROP POLICY IF EXISTS "messages: tutor read" ON messages;
DROP POLICY IF EXISTS "messages: tutor send" ON messages;
CREATE POLICY "messages: parent" ON messages
  FOR ALL USING (
    booking_id IN (
      SELECT id FROM bookings
      WHERE parent_id IN (SELECT id FROM parents WHERE user_id = auth.uid())
    )
  );
CREATE POLICY "messages: tutor" ON messages
  FOR ALL USING (
    booking_id IN (
      SELECT id FROM bookings
      WHERE tutor_id IN (SELECT id FROM tutors WHERE user_id = auth.uid())
    )
  );

DROP POLICY IF EXISTS "scr: parent read" ON session_change_requests;
CREATE POLICY "scr: parent own" ON session_change_requests
  FOR ALL TO authenticated
  USING (parent_id IN (SELECT id FROM parents WHERE user_id = auth.uid()))
  WITH CHECK (parent_id IN (SELECT id FROM parents WHERE user_id = auth.uid()));

DROP POLICY IF EXISTS "acr: parent read" ON address_change_requests;
CREATE POLICY "acr: parent own" ON address_change_requests
  FOR ALL TO authenticated
  USING (parent_id IN (SELECT id FROM parents WHERE user_id = auth.uid()))
  WITH CHECK (parent_id IN (SELECT id FROM parents WHERE user_id = auth.uid()));

COMMIT;
