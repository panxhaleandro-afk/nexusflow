
-- Add peppol_endpoint_id to clients for Peppol e-invoicing
ALTER TABLE public.clients ADD COLUMN peppol_endpoint_id text;

-- Create einvoice_status enum and add to invoices
DO $$ BEGIN
  CREATE TYPE public.einvoice_status AS ENUM ('not_sent', 'queued', 'sent', 'delivered', 'rejected');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE public.invoices ADD COLUMN einvoice_status public.einvoice_status DEFAULT 'not_sent';
