CREATE TABLE public.monthly_invoice_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  period text NOT NULL,
  trigger text NOT NULL DEFAULT 'cron',
  invoices_created integer NOT NULL DEFAULT 0,
  details jsonb NOT NULL DEFAULT '[]'::jsonb,
  error text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.monthly_invoice_runs TO authenticated;
GRANT ALL ON public.monthly_invoice_runs TO service_role;
ALTER TABLE public.monthly_invoice_runs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users view own monthly runs" ON public.monthly_invoice_runs
  FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE INDEX idx_monthly_invoice_runs_user ON public.monthly_invoice_runs(user_id, created_at DESC);