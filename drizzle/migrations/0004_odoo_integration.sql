CREATE TABLE public.odoo_settings (
  user_id uuid PRIMARY KEY,
  enabled boolean NOT NULL DEFAULT false,
  url text,
  database text,
  username text,
  api_key text,
  sales_account_code text DEFAULT '700000',
  journal_code text DEFAULT 'INV',
  tax_map jsonb NOT NULL DEFAULT '{}'::jsonb,
  last_test_at timestamptz,
  last_test_ok boolean,
  last_test_message text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT (user_id, enabled, url, database, username, sales_account_code, journal_code, tax_map, last_test_at, last_test_ok, last_test_message, created_at, updated_at) ON public.odoo_settings TO authenticated;
GRANT INSERT, UPDATE ON public.odoo_settings TO authenticated;
GRANT ALL ON public.odoo_settings TO service_role;
ALTER TABLE public.odoo_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own odoo settings select" ON public.odoo_settings FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
CREATE POLICY "Own odoo settings insert" ON public.odoo_settings FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "Own odoo settings update" ON public.odoo_settings FOR UPDATE TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);
CREATE TRIGGER odoo_settings_updated BEFORE UPDATE ON public.odoo_settings FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE OR REPLACE FUNCTION public.odoo_api_key_is_set() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.odoo_settings WHERE user_id = auth.uid() AND coalesce(api_key,'') <> '')
$$;
REVOKE EXECUTE ON FUNCTION public.odoo_api_key_is_set() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.odoo_api_key_is_set() TO authenticated, service_role;

CREATE TABLE public.client_flat_fees (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_by uuid NOT NULL,
  client_id uuid NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  label text NOT NULL,
  amount numeric NOT NULL DEFAULT 0,
  vat_rate numeric NOT NULL DEFAULT 21,
  frequency text NOT NULL DEFAULT 'monthly' CHECK (frequency IN ('monthly','quarterly','yearly')),
  start_date date NOT NULL DEFAULT current_date,
  end_date date,
  active boolean NOT NULL DEFAULT true,
  last_billed_period text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX client_flat_fees_client_idx ON public.client_flat_fees (client_id);
CREATE INDEX client_flat_fees_user_idx ON public.client_flat_fees (created_by);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.client_flat_fees TO authenticated;
GRANT ALL ON public.client_flat_fees TO service_role;
ALTER TABLE public.client_flat_fees ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own flat fees" ON public.client_flat_fees FOR ALL TO authenticated USING ((select auth.uid()) = created_by) WITH CHECK ((select auth.uid()) = created_by);
CREATE TRIGGER client_flat_fees_updated BEFORE UPDATE ON public.client_flat_fees FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

ALTER TABLE public.clients ADD COLUMN odoo_partner_id integer;
ALTER TABLE public.invoice_lines ADD COLUMN flat_fee_id uuid REFERENCES public.client_flat_fees(id) ON DELETE SET NULL;
CREATE INDEX invoice_lines_flat_fee_idx ON public.invoice_lines (flat_fee_id);
ALTER TABLE public.invoices
  ADD COLUMN odoo_move_id integer,
  ADD COLUMN odoo_name text,
  ADD COLUMN odoo_state text,
  ADD COLUMN odoo_payment_state text,
  ADD COLUMN odoo_sent_at timestamptz,
  ADD COLUMN odoo_synced_at timestamptz,
  ADD COLUMN odoo_error text;

CREATE TABLE public.odoo_sync_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  invoice_id uuid REFERENCES public.invoices(id) ON DELETE SET NULL,
  action text NOT NULL,
  ok boolean NOT NULL,
  message text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX odoo_sync_log_user_idx ON public.odoo_sync_log (user_id, created_at desc);
CREATE INDEX odoo_sync_log_invoice_idx ON public.odoo_sync_log (invoice_id);
GRANT SELECT ON public.odoo_sync_log TO authenticated;
GRANT ALL ON public.odoo_sync_log TO service_role;
ALTER TABLE public.odoo_sync_log ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own odoo log" ON public.odoo_sync_log FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);