
ALTER TABLE public.company_profiles
  ADD COLUMN IF NOT EXISTS peppol_endpoint_url text;
