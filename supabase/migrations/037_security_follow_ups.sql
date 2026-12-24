-- Security follow-ups to 036. Run after the code that saves enquiries with the
-- service role is live, or the website's enquiry form will stop saving.
-- Rollback: supabase/rollback/037_security_follow_ups_rollback.sql

BEGIN;

-- Enquiries now come in only through /api/enquiry, not straight into the table
DROP POLICY IF EXISTS "enquiries: public insert" ON enquiries;

-- Pin the search path on the functions that bypass RLS
ALTER FUNCTION tutor_accessible_student_ids() SET search_path = public, pg_temp;
ALTER FUNCTION tutor_accessible_parent_ids() SET search_path = public, pg_temp;

-- Licences and WWCC documents must never be public (already private; this records it)
UPDATE storage.buckets SET public = false WHERE id = 'tutor-documents';

COMMIT;
