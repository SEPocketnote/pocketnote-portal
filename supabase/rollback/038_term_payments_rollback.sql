-- Undoes 038_term_payments.sql. Deploy the older code first.
-- Loses which enrolments are upfront or on instalments, and instalments ticked off.
-- sessions.payment_status is left alone because 035_payments_v2 owns it.

BEGIN;
ALTER TABLE bookings DROP COLUMN IF EXISTS payment_plan;
ALTER TABLE bookings DROP COLUMN IF EXISTS instalments_total;
ALTER TABLE bookings DROP COLUMN IF EXISTS instalments_paid;
COMMIT;
