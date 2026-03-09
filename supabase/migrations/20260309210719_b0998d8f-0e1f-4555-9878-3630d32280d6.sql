
-- Table to track sent invoice reminders (avoid duplicates)
CREATE TABLE public.invoice_reminders (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  invoice_id UUID NOT NULL REFERENCES public.invoices(id) ON DELETE CASCADE,
  reminder_type TEXT NOT NULL DEFAULT 'due_date',
  sent_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  recipient_email TEXT NOT NULL,
  UNIQUE(invoice_id, reminder_type)
);

ALTER TABLE public.invoice_reminders ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own invoice reminders"
  ON public.invoice_reminders
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.invoices
      WHERE invoices.id = invoice_reminders.invoice_id
        AND invoices.created_by = auth.uid()
    )
  );

CREATE POLICY "Service role can insert reminders"
  ON public.invoice_reminders
  FOR INSERT
  WITH CHECK (true);
