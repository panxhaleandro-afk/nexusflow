-- Extend invoices with PEPPOL transmission tracking
ALTER TABLE public.invoices
  ADD COLUMN IF NOT EXISTS peppol_message_id text,
  ADD COLUMN IF NOT EXISTS peppol_sent_at timestamptz,
  ADD COLUMN IF NOT EXISTS peppol_delivered_at timestamptz,
  ADD COLUMN IF NOT EXISTS peppol_error text;

-- Per-user PEPPOL provider config
ALTER TABLE public.company_profiles
  ADD COLUMN IF NOT EXISTS peppol_provider text NOT NULL DEFAULT 'mock',
  ADD COLUMN IF NOT EXISTS peppol_api_key text,
  ADD COLUMN IF NOT EXISTS peppol_sender_id text,
  ADD COLUMN IF NOT EXISTS peppol_test_mode boolean NOT NULL DEFAULT true;

-- Full transmission audit trail
CREATE TABLE IF NOT EXISTS public.peppol_transmissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id uuid NOT NULL,
  created_by uuid NOT NULL,
  attempt_number integer NOT NULL,
  direction text NOT NULL DEFAULT 'outbound',
  provider text NOT NULL,
  participant_id_sender text,
  participant_id_receiver text,
  document_type text,
  request_payload text,
  response_status integer,
  response_body jsonb,
  message_id text,
  status text NOT NULL DEFAULT 'pending',
  error text,
  mlr_received_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_peppol_transmissions_invoice ON public.peppol_transmissions(invoice_id);
CREATE INDEX IF NOT EXISTS idx_peppol_transmissions_created_by ON public.peppol_transmissions(created_by);

ALTER TABLE public.peppol_transmissions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage own peppol transmissions"
ON public.peppol_transmissions
FOR ALL
USING (auth.uid() = created_by)
WITH CHECK (auth.uid() = created_by);