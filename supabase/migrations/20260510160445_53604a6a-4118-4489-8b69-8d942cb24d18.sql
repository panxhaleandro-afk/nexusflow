
-- Add is_test_data flag to all tables that will be populated by the seed
ALTER TABLE public.profiles            ADD COLUMN IF NOT EXISTS is_test_data boolean NOT NULL DEFAULT false;
ALTER TABLE public.subscriptions       ADD COLUMN IF NOT EXISTS is_test_data boolean NOT NULL DEFAULT false;
ALTER TABLE public.user_roles          ADD COLUMN IF NOT EXISTS is_test_data boolean NOT NULL DEFAULT false;
ALTER TABLE public.clients             ADD COLUMN IF NOT EXISTS is_test_data boolean NOT NULL DEFAULT false;
ALTER TABLE public.contact_persons     ADD COLUMN IF NOT EXISTS is_test_data boolean NOT NULL DEFAULT false;
ALTER TABLE public.client_compliance   ADD COLUMN IF NOT EXISTS is_test_data boolean NOT NULL DEFAULT false;
ALTER TABLE public.client_notes        ADD COLUMN IF NOT EXISTS is_test_data boolean NOT NULL DEFAULT false;
ALTER TABLE public.deadlines           ADD COLUMN IF NOT EXISTS is_test_data boolean NOT NULL DEFAULT false;
ALTER TABLE public.tasks               ADD COLUMN IF NOT EXISTS is_test_data boolean NOT NULL DEFAULT false;
ALTER TABLE public.invoices            ADD COLUMN IF NOT EXISTS is_test_data boolean NOT NULL DEFAULT false;
ALTER TABLE public.invoice_lines       ADD COLUMN IF NOT EXISTS is_test_data boolean NOT NULL DEFAULT false;
ALTER TABLE public.expenses            ADD COLUMN IF NOT EXISTS is_test_data boolean NOT NULL DEFAULT false;
ALTER TABLE public.time_entries        ADD COLUMN IF NOT EXISTS is_test_data boolean NOT NULL DEFAULT false;

-- Partial indexes to make purge fast
CREATE INDEX IF NOT EXISTS idx_clients_test       ON public.clients (id)       WHERE is_test_data = true;
CREATE INDEX IF NOT EXISTS idx_invoices_test      ON public.invoices (id)      WHERE is_test_data = true;
CREATE INDEX IF NOT EXISTS idx_deadlines_test     ON public.deadlines (id)     WHERE is_test_data = true;
CREATE INDEX IF NOT EXISTS idx_profiles_test_user ON public.profiles (user_id) WHERE is_test_data = true;

-- Purge function: returns the list of test auth.user ids so the edge function can delete them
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

  -- Capture test user ids from profiles (the source of truth for "who is a test user")
  SELECT array_agg(user_id) INTO user_ids FROM public.profiles WHERE is_test_data = true;

  -- Delete in dependency order
  DELETE FROM public.invoice_lines     WHERE is_test_data = true;
  DELETE FROM public.invoices          WHERE is_test_data = true;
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

-- Counter view for the admin UI
CREATE OR REPLACE FUNCTION public.count_test_data()
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Only admins can count test data';
  END IF;
  RETURN jsonb_build_object(
    'users',     (SELECT count(*) FROM public.profiles  WHERE is_test_data = true),
    'clients',   (SELECT count(*) FROM public.clients   WHERE is_test_data = true),
    'invoices',  (SELECT count(*) FROM public.invoices  WHERE is_test_data = true),
    'deadlines', (SELECT count(*) FROM public.deadlines WHERE is_test_data = true)
  );
END;
$$;
