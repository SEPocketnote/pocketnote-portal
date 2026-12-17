-- RLS checks for 036_lock_down_owner_rls.sql. Run against a STAGING database only.
-- Everything runs inside a transaction that is rolled back, so no data changes.
--
-- Usage (pick a real parent user id and tutor user id from the staging auth.users):
--   psql "$STAGING_DB_URL" -v parent_uid="'<uuid>'" -v tutor_uid="'<uuid>'" -f supabase/tests/036_rls_checks.sql
--
-- Each check prints PASS or FAIL. Any FAIL means the policies don't behave as intended.

BEGIN;

CREATE TEMP TABLE rls_results (check_name text, result text) ON COMMIT DROP;
GRANT ALL ON rls_results TO authenticated;

-- ── As a parent ─────────────────────────────────────────────────────────────
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', json_build_object('sub', :parent_uid, 'role', 'authenticated')::text, true);

DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM profiles WHERE id = auth.uid();
  INSERT INTO rls_results VALUES ('parent can read own profile', CASE WHEN n = 1 THEN 'PASS' ELSE 'FAIL' END);

  UPDATE profiles SET role = 'admin' WHERE id = auth.uid();
  GET DIAGNOSTICS n = ROW_COUNT;
  INSERT INTO rls_results VALUES ('parent cannot make self admin', CASE WHEN n = 0 THEN 'PASS' ELSE 'FAIL' END);

  SELECT count(*) INTO n FROM parents WHERE user_id = auth.uid();
  INSERT INTO rls_results VALUES ('parent can read own parent row', CASE WHEN n = 1 THEN 'PASS' ELSE 'FAIL' END);

  UPDATE parents SET stripe_customer_id = 'cus_fake' WHERE user_id = auth.uid();
  GET DIAGNOSTICS n = ROW_COUNT;
  INSERT INTO rls_results VALUES ('parent cannot change stripe_customer_id', CASE WHEN n = 0 THEN 'PASS' ELSE 'FAIL' END);

  UPDATE messages SET body = 'tampered';
  GET DIAGNOSTICS n = ROW_COUNT;
  INSERT INTO rls_results VALUES ('parent cannot edit messages', CASE WHEN n = 0 THEN 'PASS' ELSE 'FAIL' END);

  DELETE FROM messages;
  GET DIAGNOSTICS n = ROW_COUNT;
  INSERT INTO rls_results VALUES ('parent cannot delete messages', CASE WHEN n = 0 THEN 'PASS' ELSE 'FAIL' END);

  UPDATE session_change_requests SET status = 'approved';
  GET DIAGNOSTICS n = ROW_COUNT;
  INSERT INTO rls_results VALUES ('parent cannot approve own change request', CASE WHEN n = 0 THEN 'PASS' ELSE 'FAIL' END);

  BEGIN
    INSERT INTO messages (booking_id, sender_id, sender_role, body)
    SELECT b.id, gen_random_uuid(), 'tutor', 'spoofed'
    FROM bookings b WHERE b.parent_id IN (SELECT id FROM parents WHERE user_id = auth.uid()) LIMIT 1;
    INSERT INTO rls_results VALUES ('parent cannot send as someone else', CASE WHEN NOT FOUND THEN 'SKIP (no booking)' ELSE 'FAIL' END);
  EXCEPTION WHEN insufficient_privilege OR check_violation THEN
    INSERT INTO rls_results VALUES ('parent cannot send as someone else', 'PASS');
  WHEN OTHERS THEN
    INSERT INTO rls_results VALUES ('parent cannot send as someone else', 'INCONCLUSIVE: ' || SQLERRM);
  END;

  BEGIN
    INSERT INTO messages (booking_id, sender_id, sender_role, body)
    SELECT b.id, auth.uid(), 'parent', 'rls test'
    FROM bookings b WHERE b.parent_id IN (SELECT id FROM parents WHERE user_id = auth.uid()) LIMIT 1;
    INSERT INTO rls_results VALUES ('parent can send message in own booking', CASE WHEN FOUND THEN 'PASS' ELSE 'SKIP (no booking)' END);
  EXCEPTION WHEN insufficient_privilege OR check_violation THEN
    INSERT INTO rls_results VALUES ('parent can send message in own booking', 'FAIL');
  WHEN OTHERS THEN
    INSERT INTO rls_results VALUES ('parent can send message in own booking', 'INCONCLUSIVE: ' || SQLERRM);
  END;
END $$;

RESET ROLE;

-- ── As a tutor ──────────────────────────────────────────────────────────────
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', json_build_object('sub', :tutor_uid, 'role', 'authenticated')::text, true);

DO $$
DECLARE n int;
BEGIN
  UPDATE profiles SET role = 'admin' WHERE id = auth.uid();
  GET DIAGNOSTICS n = ROW_COUNT;
  INSERT INTO rls_results VALUES ('tutor cannot make self admin', CASE WHEN n = 0 THEN 'PASS' ELSE 'FAIL' END);

  SELECT count(*) INTO n FROM tutors WHERE user_id = auth.uid();
  INSERT INTO rls_results VALUES ('tutor can read own tutor row', CASE WHEN n = 1 THEN 'PASS' ELSE 'FAIL' END);

  UPDATE tutors SET online_rate_override_cents = 999999 WHERE user_id = auth.uid();
  GET DIAGNOSTICS n = ROW_COUNT;
  INSERT INTO rls_results VALUES ('tutor cannot change own pay rate', CASE WHEN n = 0 THEN 'PASS' ELSE 'FAIL' END);

  UPDATE invoices SET status = 'paid';
  GET DIAGNOSTICS n = ROW_COUNT;
  INSERT INTO rls_results VALUES ('tutor cannot mark invoices paid', CASE WHEN n = 0 THEN 'PASS' ELSE 'FAIL' END);

  BEGIN
    INSERT INTO invoices (tutor_id, period_start, period_end, sessions_count, amount)
    SELECT id, current_date, current_date, 1, 999999 FROM tutors WHERE user_id = auth.uid();
    INSERT INTO rls_results VALUES ('tutor cannot create invoice directly', 'FAIL');
  EXCEPTION WHEN insufficient_privilege OR check_violation THEN
    INSERT INTO rls_results VALUES ('tutor cannot create invoice directly', 'PASS');
  WHEN OTHERS THEN
    INSERT INTO rls_results VALUES ('tutor cannot create invoice directly', 'INCONCLUSIVE: ' || SQLERRM);
  END;

  SELECT count(*) INTO n FROM invoices;
  INSERT INTO rls_results VALUES ('tutor can still read own invoices (' || n || ' visible)', 'INFO');
END $$;

RESET ROLE;

SELECT * FROM rls_results;

ROLLBACK;
