
-- ============================================================
-- 1. Storage UPDATE policies for kyc-documents & expense-documents
-- ============================================================
CREATE POLICY "Users can update own kyc documents"
ON storage.objects
FOR UPDATE
TO authenticated
USING (bucket_id = 'kyc-documents' AND (storage.foldername(name))[1] = auth.uid()::text)
WITH CHECK (bucket_id = 'kyc-documents' AND (storage.foldername(name))[1] = auth.uid()::text);

CREATE POLICY "Users can update own expense docs"
ON storage.objects
FOR UPDATE
TO authenticated
USING (bucket_id = 'expense-documents' AND (storage.foldername(name))[1] = auth.uid()::text)
WITH CHECK (bucket_id = 'expense-documents' AND (storage.foldername(name))[1] = auth.uid()::text);

-- ============================================================
-- 2. Lock down subscriptions: prevent self-upgrade
-- ============================================================
DROP POLICY IF EXISTS "Users can insert own subscription" ON public.subscriptions;
DROP POLICY IF EXISTS "Users can update own subscription" ON public.subscriptions;

-- SELECT policy preserved (users still see their own subscription).
-- Writes are now allowed only through service_role (edge functions / admin code).
-- handle_new_user trigger uses SECURITY DEFINER so it bypasses RLS.

-- ============================================================
-- 3. Contact form rate limit (per-email, 5/5min)
-- ============================================================
CREATE OR REPLACE FUNCTION public.rate_limit_contact_messages()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  recent_count integer;
BEGIN
  SELECT count(*) INTO recent_count
  FROM public.contact_messages
  WHERE lower(email) = lower(NEW.email)
    AND created_at > now() - interval '5 minutes';

  IF recent_count >= 5 THEN
    RAISE EXCEPTION 'Trop de messages envoyés. Veuillez réessayer dans quelques minutes.'
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS contact_messages_rate_limit ON public.contact_messages;
CREATE TRIGGER contact_messages_rate_limit
BEFORE INSERT ON public.contact_messages
FOR EACH ROW
EXECUTE FUNCTION public.rate_limit_contact_messages();

REVOKE EXECUTE ON FUNCTION public.rate_limit_contact_messages() FROM PUBLIC, anon, authenticated;

-- ============================================================
-- 4. Helper to expose only "is a Peppol API key saved?" to the UI
-- ============================================================
CREATE OR REPLACE FUNCTION public.peppol_api_key_is_set()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    (SELECT length(peppol_api_key) > 0
       FROM public.company_profiles
      WHERE user_id = auth.uid()
      LIMIT 1),
    false
  );
$$;

REVOKE EXECUTE ON FUNCTION public.peppol_api_key_is_set() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.peppol_api_key_is_set() TO authenticated;
