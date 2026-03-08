
-- Phase 1: Add enrichment columns to clients table
ALTER TABLE public.clients
  ADD COLUMN IF NOT EXISTS company_number text,
  ADD COLUMN IF NOT EXISTS nace_codes text[],
  ADD COLUMN IF NOT EXISTS tax_regime text,
  ADD COLUMN IF NOT EXISTS intervat_access text,
  ADD COLUMN IF NOT EXISTS myminfin_access text;

-- Phase 2: Extend deadline_status enum with workflow steps
ALTER TYPE public.deadline_status ADD VALUE IF NOT EXISTS 'documents_requested';
ALTER TYPE public.deadline_status ADD VALUE IF NOT EXISTS 'documents_received';
ALTER TYPE public.deadline_status ADD VALUE IF NOT EXISTS 'prepared';
ALTER TYPE public.deadline_status ADD VALUE IF NOT EXISTS 'under_review';
ALTER TYPE public.deadline_status ADD VALUE IF NOT EXISTS 'filed';

-- Phase 2: Add filing tracking columns to deadlines
ALTER TABLE public.deadlines
  ADD COLUMN IF NOT EXISTS filing_reference text,
  ADD COLUMN IF NOT EXISTS filing_date date;
