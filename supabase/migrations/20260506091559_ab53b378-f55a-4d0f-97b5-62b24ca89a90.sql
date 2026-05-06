ALTER TABLE public.clients
  ADD COLUMN IF NOT EXISTS peppol_capable boolean,
  ADD COLUMN IF NOT EXISTS peppol_participant_id text,
  ADD COLUMN IF NOT EXISTS peppol_document_types text[],
  ADD COLUMN IF NOT EXISTS peppol_smp_url text,
  ADD COLUMN IF NOT EXISTS peppol_lookup_at timestamptz,
  ADD COLUMN IF NOT EXISTS peppol_lookup_error text;