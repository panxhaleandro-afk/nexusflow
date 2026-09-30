ALTER TABLE public.expenses
  ADD COLUMN IF NOT EXISTS rebillable boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS markup_percent numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS invoiced boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS invoice_id uuid REFERENCES public.invoices(id) ON DELETE SET NULL;
ALTER TABLE public.invoice_lines
  ADD COLUMN IF NOT EXISTS expense_id uuid REFERENCES public.expenses(id) ON DELETE SET NULL;
CREATE OR REPLACE FUNCTION public.release_expenses_on_invoice_delete()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  UPDATE public.expenses SET invoiced = false, invoice_id = NULL WHERE invoice_id = OLD.id;
  RETURN OLD;
END; $$;
CREATE TRIGGER trg_release_expenses_on_invoice_delete
BEFORE DELETE ON public.invoices FOR EACH ROW EXECUTE FUNCTION public.release_expenses_on_invoice_delete();