
-- Fix: restrict INSERT to authenticated users who own the invoice
DROP POLICY "Service role can insert reminders" ON public.invoice_reminders;

CREATE POLICY "Insert reminders for own invoices"
  ON public.invoice_reminders
  FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.invoices
      WHERE invoices.id = invoice_reminders.invoice_id
        AND invoices.created_by = auth.uid()
    )
  );
