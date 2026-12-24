-- Reopens direct inserts into enquiries. The other 037 changes are safe to keep.
CREATE POLICY "enquiries: public insert" ON enquiries
  FOR INSERT WITH CHECK (TRUE);
