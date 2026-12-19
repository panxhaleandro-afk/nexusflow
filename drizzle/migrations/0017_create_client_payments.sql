CREATE TABLE public.client_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_by uuid NOT NULL,
  client_id uuid NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  invoice_id uuid REFERENCES public.invoices(id) ON DELETE SET NULL,
  amount numeric NOT NULL CHECK (amount > 0),
  payment_date date NOT NULL DEFAULT CURRENT_DATE,
  payment_method text NOT NULL DEFAULT 'bank_transfer',
  reference text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX client_payments_created_by_date_idx ON public.client_payments (created_by, payment_date DESC);
CREATE INDEX client_payments_client_id_idx ON public.client_payments (client_id);
CREATE INDEX client_payments_invoice_id_idx ON public.client_payments (invoice_id);

CREATE OR REPLACE FUNCTION public.guard_client_payment_invoice()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $fn$
DECLARE
  inv_client uuid;
BEGIN
  IF NEW.invoice_id IS NOT NULL THEN
    SELECT client_id INTO inv_client FROM public.invoices WHERE id = NEW.invoice_id;
    IF inv_client IS NULL OR inv_client <> NEW.client_id THEN
      RAISE EXCEPTION 'Payment invoice must belong to the same client';
    END IF;
  END IF;
  RETURN NEW;
END;
$fn$;

CREATE TRIGGER trg_guard_client_payment_invoice
BEFORE INSERT OR UPDATE ON public.client_payments
FOR EACH ROW EXECUTE FUNCTION public.guard_client_payment_invoice();

GRANT SELECT, INSERT, UPDATE, DELETE ON public.client_payments TO authenticated;
GRANT ALL ON public.client_payments TO service_role;

ALTER TABLE public.client_payments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users and firm admins can read client payments"
ON public.client_payments FOR SELECT TO authenticated
USING (
  (select auth.uid()) = created_by
  OR created_by IN (SELECT public.firm_managed_user_ids())
);

CREATE POLICY "Users and firm admins can insert client payments"
ON public.client_payments FOR INSERT TO authenticated
WITH CHECK (
  (select auth.uid()) = created_by
  OR created_by IN (SELECT public.firm_managed_user_ids())
);

CREATE POLICY "Users and firm admins can update client payments"
ON public.client_payments FOR UPDATE TO authenticated
USING (
  (select auth.uid()) = created_by
  OR created_by IN (SELECT public.firm_managed_user_ids())
)
WITH CHECK (
  (select auth.uid()) = created_by
  OR created_by IN (SELECT public.firm_managed_user_ids())
);

CREATE POLICY "Users and firm admins can delete client payments"
ON public.client_payments FOR DELETE TO authenticated
USING (
  (select auth.uid()) = created_by
  OR created_by IN (SELECT public.firm_managed_user_ids())
);