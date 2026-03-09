
-- Function to generate next sequential invoice number (YYYY-NNN)
CREATE OR REPLACE FUNCTION public.next_invoice_number(_user_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  current_year text := extract(year from now())::text;
  last_seq integer;
BEGIN
  SELECT max(
    CASE 
      WHEN invoice_number ~ ('^' || current_year || '-\d+$')
      THEN substring(invoice_number from length(current_year) + 2)::integer
      ELSE 0
    END
  )
  INTO last_seq
  FROM public.invoices
  WHERE created_by = _user_id
    AND invoice_number LIKE current_year || '-%';

  last_seq := coalesce(last_seq, 0) + 1;
  RETURN current_year || '-' || lpad(last_seq::text, 3, '0');
END;
$$;

-- Trigger to prevent deletion of sent/paid invoices
CREATE OR REPLACE FUNCTION public.prevent_delete_sent_invoices()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $$
BEGIN
  IF OLD.status IN ('sent', 'paid') THEN
    RAISE EXCEPTION 'Cannot delete an invoice with status %', OLD.status;
  END IF;
  RETURN OLD;
END;
$$;

CREATE TRIGGER trg_prevent_delete_sent_invoices
  BEFORE DELETE ON public.invoices
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_delete_sent_invoices();
