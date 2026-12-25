-- How each enrolment is being paid for, ticked off by hand.
-- Run BEFORE deploying the code that uses it. Safe to run more than once.
-- Rollback: supabase/rollback/038_term_payments_rollback.sql

BEGIN;

-- NULL = pays per session (all existing enrolments)
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS payment_plan TEXT
  CHECK (payment_plan IN ('upfront', 'instalments'));
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS instalments_total SMALLINT
  CHECK (instalments_total BETWEEN 2 AND 12);
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS instalments_paid SMALLINT NOT NULL DEFAULT 0
  CHECK (instalments_paid >= 0);

-- Already added by 035_payments_v2; here so this file works on its own.
-- pending = Unpaid, paid = Paid, waived = Free, NULL = not set
ALTER TABLE sessions ADD COLUMN IF NOT EXISTS payment_status TEXT
  CHECK (payment_status IN ('pending', 'paid', 'failed', 'waived', 'credited'));

-- Sessions that already have a payment recorded against them count as paid
UPDATE sessions s SET payment_status = 'paid'
WHERE s.payment_status IS NULL
  AND EXISTS (SELECT 1 FROM payments p WHERE p.session_id = s.id AND p.status = 'paid');

COMMIT;
