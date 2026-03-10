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
  PERFORM pg_advisory_xact_lock(hashtext('invoice_number_' || _user_id::text));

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