
-- PEPPOL lookup history
CREATE TABLE public.peppol_lookup_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL,
  created_by uuid NOT NULL,
  capable boolean NOT NULL,
  participant_id text,
  smp_url text,
  document_types text[],
  error text,
  source text NOT NULL DEFAULT 'manual',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_peppol_history_client ON public.peppol_lookup_history(client_id, created_at DESC);

ALTER TABLE public.peppol_lookup_history ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users view own peppol history"
ON public.peppol_lookup_history FOR SELECT
USING (auth.uid() = created_by);

CREATE POLICY "Users insert own peppol history"
ON public.peppol_lookup_history FOR INSERT
WITH CHECK (auth.uid() = created_by);

CREATE POLICY "Admins view all peppol history"
ON public.peppol_lookup_history FOR SELECT
TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role));
