-- Peppol needs to know why a line carries no VAT; the app asks for it before export or sending.
ALTER TABLE public.invoices ADD COLUMN IF NOT EXISTS zero_vat_reason text;
ALTER TABLE public.invoices DROP CONSTRAINT IF EXISTS invoices_zero_vat_reason_check;
ALTER TABLE public.invoices ADD CONSTRAINT invoices_zero_vat_reason_check
 CHECK (zero_vat_reason IN ('exempt', 'small_business', 'disbursement', 'outside_belgium', 'reverse_charge', 'intra_eu', 'export', 'zero_rate'));
