ALTER TABLE public.invoices DROP CONSTRAINT invoices_invoice_number_key;
ALTER TABLE public.invoices ADD CONSTRAINT invoices_created_by_invoice_number_key UNIQUE (created_by, invoice_number);