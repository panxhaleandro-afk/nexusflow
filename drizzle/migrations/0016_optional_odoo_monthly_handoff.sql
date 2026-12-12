ALTER TABLE public.odoo_settings ADD COLUMN monthly_auto_transfer boolean NOT NULL DEFAULT false;
GRANT SELECT (monthly_auto_transfer) ON public.odoo_settings TO authenticated;
ALTER TABLE public.invoices ADD COLUMN odoo_transfer_started_at timestamptz;