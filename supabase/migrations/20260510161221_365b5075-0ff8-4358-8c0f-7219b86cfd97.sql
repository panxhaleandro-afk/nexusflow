CREATE OR REPLACE FUNCTION public.purge_test_data()
RETURNS TABLE (deleted_user_ids uuid[])
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  user_ids uuid[];
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Only admins can purge test data';
  END IF;

  SELECT array_agg(user_id) INTO user_ids FROM public.profiles WHERE is_test_data = true;

  -- Disable the protective trigger only for this transaction so we can purge sent/paid test invoices.
  ALTER TABLE public.invoices DISABLE TRIGGER USER;

  DELETE FROM public.invoice_lines     WHERE is_test_data = true;
  DELETE FROM public.invoices          WHERE is_test_data = true;

  ALTER TABLE public.invoices ENABLE TRIGGER USER;

  DELETE FROM public.expenses          WHERE is_test_data = true;
  DELETE FROM public.time_entries      WHERE is_test_data = true;
  DELETE FROM public.tasks             WHERE is_test_data = true;
  DELETE FROM public.deadlines         WHERE is_test_data = true;
  DELETE FROM public.client_notes      WHERE is_test_data = true;
  DELETE FROM public.client_compliance WHERE is_test_data = true;
  DELETE FROM public.contact_persons   WHERE is_test_data = true;
  DELETE FROM public.clients           WHERE is_test_data = true;
  DELETE FROM public.subscriptions     WHERE is_test_data = true;
  DELETE FROM public.user_roles        WHERE is_test_data = true;
  DELETE FROM public.profiles          WHERE is_test_data = true;

  RETURN QUERY SELECT COALESCE(user_ids, ARRAY[]::uuid[]);
END;
$$;