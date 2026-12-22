-- 1. Second factor: a user with a verified factor needs an aal2 session to reach any data.
CREATE OR REPLACE FUNCTION public.mfa_satisfied()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT auth.uid() IS NULL
    OR coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
    OR NOT EXISTS (SELECT 1 FROM auth.mfa_factors f WHERE f.user_id = auth.uid() AND f.status = 'verified')
$$;
REVOKE ALL ON FUNCTION public.mfa_satisfied() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mfa_satisfied() TO authenticated, service_role;

-- Stops the migration here if the owner cannot read auth.mfa_factors, before any policy depends on it.
SELECT public.mfa_satisfied();

-- Admin RPCs run with elevated rights and skip RLS, so the caller's own role check needs it too.
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT (_user_id IS DISTINCT FROM auth.uid() OR public.mfa_satisfied())
     AND EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
$$;

-- 2. Approved hours: every update is checked, not only a change of approval_status.
CREATE OR REPLACE FUNCTION public.guard_time_entry_approval()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  may_approve boolean := auth.uid() IS NULL OR public.is_firm_approver();
BEGIN
  IF TG_OP = 'UPDATE' AND OLD.approval_status = 'approved' AND NOT may_approve THEN
    IF (NEW.duration_minutes, NEW.hourly_rate, NEW.client_id, NEW.date, NEW.billable, NEW.created_by)
       IS DISTINCT FROM (OLD.duration_minutes, OLD.hourly_rate, OLD.client_id, OLD.date, OLD.billable, OLD.created_by) THEN
      IF OLD.invoiced THEN
        RAISE EXCEPTION 'Ces heures validées sont déjà facturées et ne peuvent plus être modifiées' USING ERRCODE = 'insufficient_privilege';
      END IF;
      NEW.approval_status := 'draft';
    ELSIF NEW.approval_status = 'approved' THEN
      NEW.approved_at := OLD.approved_at;
      NEW.approved_by := OLD.approved_by;
    END IF;
  END IF;
  IF NEW.approval_status = 'approved' AND (TG_OP = 'INSERT' OR OLD.approval_status IS DISTINCT FROM 'approved') THEN
    IF NOT may_approve THEN
      RAISE EXCEPTION 'Un collaborateur ne peut pas valider des heures' USING ERRCODE = 'insufficient_privilege';
    END IF;
    NEW.approved_at := now();
    NEW.approved_by := auth.uid();
  ELSIF NEW.approval_status <> 'approved' THEN
    NEW.approved_at := NULL;
    NEW.approved_by := NULL;
  END IF;
  RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS trg_guard_time_entry_approval ON public.time_entries;
CREATE TRIGGER trg_guard_time_entry_approval BEFORE INSERT OR UPDATE ON public.time_entries
  FOR EACH ROW EXECUTE FUNCTION public.guard_time_entry_approval();

-- 3. Billing rows may only point at clients, hours, expenses and advances of the caller's own firm.
CREATE OR REPLACE FUNCTION public.guard_client_reference()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR NEW.client_id IS NULL THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' THEN
    IF NEW.client_id IS NOT DISTINCT FROM OLD.client_id THEN RETURN NEW; END IF;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.clients c WHERE c.id = NEW.client_id AND c.created_by IN (SELECT public.firm_peer_user_ids())) THEN
    RAISE EXCEPTION 'Client introuvable dans votre cabinet' USING ERRCODE = 'insufficient_privilege';
  END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER trg_guard_client_reference BEFORE INSERT OR UPDATE OF client_id ON public.invoices
  FOR EACH ROW EXECUTE FUNCTION public.guard_client_reference();
CREATE TRIGGER trg_guard_client_reference BEFORE INSERT OR UPDATE OF client_id ON public.time_entries
  FOR EACH ROW EXECUTE FUNCTION public.guard_client_reference();
CREATE TRIGGER trg_guard_client_reference BEFORE INSERT OR UPDATE OF client_id ON public.expenses
  FOR EACH ROW EXECUTE FUNCTION public.guard_client_reference();
CREATE TRIGGER trg_guard_client_reference BEFORE INSERT OR UPDATE OF client_id ON public.client_flat_fees
  FOR EACH ROW EXECUTE FUNCTION public.guard_client_reference();

CREATE OR REPLACE FUNCTION public.guard_invoice_line_sources()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL THEN RETURN NEW; END IF;
  IF (NEW.expense_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.expenses s WHERE s.id = NEW.expense_id AND s.created_by IN (SELECT public.firm_managed_user_ids())))
  OR (NEW.time_entry_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.time_entries s WHERE s.id = NEW.time_entry_id AND s.created_by IN (SELECT public.firm_managed_user_ids())))
  OR (NEW.advance_origin_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.invoices s WHERE s.id = NEW.advance_origin_id AND s.created_by IN (SELECT public.firm_managed_user_ids())))
  THEN
    RAISE EXCEPTION 'Cette prestation, ce frais ou cet acompte ne fait pas partie de votre cabinet' USING ERRCODE = 'insufficient_privilege';
  END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER trg_guard_invoice_line_sources BEFORE INSERT OR UPDATE OF expense_id, time_entry_id, advance_origin_id ON public.invoice_lines
  FOR EACH ROW EXECUTE FUNCTION public.guard_invoice_line_sources();
REVOKE ALL ON FUNCTION public.guard_client_reference(), public.guard_invoice_line_sources() FROM PUBLIC, anon, authenticated;

-- 4. Paid AI and lookup calls: one daily counter per user, written only by edge functions.
CREATE TABLE public.ai_usage (
  user_id uuid NOT NULL,
  day date NOT NULL,
  calls integer NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, day)
);
ALTER TABLE public.ai_usage ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.ai_usage FROM anon, authenticated;
GRANT ALL ON public.ai_usage TO service_role;
CREATE OR REPLACE FUNCTION public.consume_ai_quota(_user uuid, _limit integer)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF _limit < 1 THEN RETURN false; END IF;
  INSERT INTO public.ai_usage AS u (user_id, day, calls)
  VALUES (_user, (now() AT TIME ZONE 'Europe/Brussels')::date, 1)
  ON CONFLICT (user_id, day) DO UPDATE SET calls = u.calls + 1 WHERE u.calls < _limit;
  RETURN FOUND;
END; $$;
REVOKE ALL ON FUNCTION public.consume_ai_quota(uuid, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_ai_quota(uuid, integer) TO service_role;

-- 5. FPS Finance accounts: correct the defaults and the profiles that still hold them.
ALTER TABLE public.company_profiles
  ALTER COLUMN spf_vat_iban SET DEFAULT 'BE41679200364210',
  ALTER COLUMN spf_va_iban SET DEFAULT 'BE61679200229117',
  ALTER COLUMN spf_vat_bic SET DEFAULT 'GEBABEBB',
  ALTER COLUMN spf_va_bic SET DEFAULT 'GEBABEBB';
UPDATE public.company_profiles SET spf_vat_iban = 'BE41679200364210'
  WHERE upper(replace(spf_vat_iban, ' ', '')) = 'BE39679200229319';
UPDATE public.company_profiles SET spf_va_iban = 'BE61679200229117'
  WHERE upper(replace(spf_va_iban, ' ', '')) = 'BE61679200400617';
-- These accounts moved from bpost to BNP Paribas Fortis.
UPDATE public.company_profiles SET spf_vat_bic = 'GEBABEBB' WHERE upper(spf_vat_bic) = 'PCHQBEBB';
UPDATE public.company_profiles SET spf_va_bic = 'GEBABEBB' WHERE upper(spf_va_bic) = 'PCHQBEBB';

-- 6. The Peppol and Odoo keys are write-only for signed-in users; edge functions read them with the
-- service role. The REVOKE matters: a table-wide default grant would override the column list.
DO $$
DECLARE t record; cols text;
BEGIN
  FOR t IN SELECT * FROM (VALUES ('company_profiles', 'peppol_api_key'), ('odoo_settings', 'api_key')) AS v(tbl, secret) LOOP
    SELECT string_agg(quote_ident(column_name), ', ') INTO cols FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = t.tbl AND column_name <> t.secret;
    EXECUTE format('REVOKE SELECT ON public.%I FROM PUBLIC, anon, authenticated', t.tbl);
    EXECUTE format('GRANT SELECT (%s) ON public.%I TO authenticated', cols, t.tbl);
    EXECUTE format('GRANT SELECT ON public.%I TO service_role', t.tbl);
  END LOOP;
END $$;

-- 7. Firm invitations: a member becomes active only when that person accepts while signed in.
CREATE OR REPLACE FUNCTION public.my_firm_invitations()
RETURNS TABLE (id uuid, firm_name text, role text, invited_by text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT m.id, f.name, m.role::text, u.email::text
    FROM public.firm_members m
    JOIN public.firms f ON f.id = m.firm_id
    LEFT JOIN auth.users u ON u.id = f.owner_id
   WHERE m.user_id = auth.uid() AND m.status = 'invited' AND public.mfa_satisfied()
$$;
CREATE OR REPLACE FUNCTION public.respond_firm_invitation(_id uuid, _accept boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR _accept IS NULL OR NOT public.mfa_satisfied() THEN
    RAISE EXCEPTION 'Connexion requise' USING ERRCODE = 'insufficient_privilege';
  END IF;
  UPDATE public.firm_members SET status = CASE WHEN _accept THEN 'active' ELSE 'removed' END
   WHERE id = _id AND user_id = auth.uid() AND status = 'invited';
  IF NOT FOUND THEN RAISE EXCEPTION 'Invitation introuvable ou déjà traitée'; END IF;
END; $$;
REVOKE ALL ON FUNCTION public.my_firm_invitations(), public.respond_firm_invitation(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_firm_invitations(), public.respond_firm_invitation(uuid, boolean) TO authenticated;

-- 8. Apply the second-factor rule to every table under RLS and to stored files.
DO $$
DECLARE t record;
BEGIN
  FOR t IN SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
            WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p') AND c.relrowsecurity LOOP
    EXECUTE format('CREATE POLICY "Require second factor" ON public.%I AS RESTRICTIVE FOR ALL TO authenticated USING ((SELECT public.mfa_satisfied())) WITH CHECK ((SELECT public.mfa_satisfied()))', t.relname);
  END LOOP;
END $$;
CREATE POLICY "Require second factor" ON storage.objects AS RESTRICTIVE FOR ALL TO authenticated
  USING ((SELECT public.mfa_satisfied())) WITH CHECK ((SELECT public.mfa_satisfied()));
