CREATE TABLE public.firms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL UNIQUE,
  name text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.firm_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  firm_id uuid NOT NULL REFERENCES public.firms(id) ON DELETE CASCADE,
  user_id uuid,
  email text NOT NULL,
  role text NOT NULL DEFAULT 'collaborator' CHECK (role IN ('admin','partner','manager','collaborator')),
  status text NOT NULL DEFAULT 'invited' CHECK (status IN ('invited','active','removed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (firm_id, email)
);
CREATE INDEX firm_members_user_idx ON public.firm_members (user_id, firm_id);
GRANT SELECT ON public.firms, public.firm_members TO authenticated;
GRANT ALL ON public.firms, public.firm_members TO service_role;
ALTER TABLE public.firms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.firm_members ENABLE ROW LEVEL SECURITY;

-- Firms the caller belongs to (as owner or active member)
CREATE OR REPLACE FUNCTION public.user_firm_ids()
RETURNS SETOF uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT id FROM public.firms WHERE owner_id = auth.uid()
  UNION SELECT firm_id FROM public.firm_members WHERE user_id = auth.uid() AND status = 'active'
$$;
-- Users whose data the caller may see/manage as firm admin (owner, admin or partner), self included
CREATE OR REPLACE FUNCTION public.firm_managed_user_ids()
RETURNS SETOF uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH admin_firms AS (
    SELECT id FROM public.firms WHERE owner_id = auth.uid()
    UNION SELECT firm_id FROM public.firm_members WHERE user_id = auth.uid() AND status = 'active' AND role IN ('admin','partner')
  )
  SELECT auth.uid()
  UNION SELECT f.owner_id FROM public.firms f JOIN admin_firms a ON a.id = f.id
  UNION SELECT m.user_id FROM public.firm_members m JOIN admin_firms a ON a.id = m.firm_id WHERE m.status = 'active' AND m.user_id IS NOT NULL
$$;
-- Users in any firm the caller belongs to (for shared client list)
CREATE OR REPLACE FUNCTION public.firm_peer_user_ids()
RETURNS SETOF uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT auth.uid()
  UNION SELECT f.owner_id FROM public.firms f WHERE f.id IN (SELECT public.user_firm_ids())
  UNION SELECT m.user_id FROM public.firm_members m WHERE m.firm_id IN (SELECT public.user_firm_ids()) AND m.status = 'active' AND m.user_id IS NOT NULL
$$;
CREATE OR REPLACE FUNCTION public.is_firm_approver()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT NOT EXISTS (SELECT 1 FROM public.firm_members WHERE user_id = auth.uid() AND status = 'active' AND role = 'collaborator')
     AND NOT public.is_collaborator(auth.uid())
$$;
REVOKE EXECUTE ON FUNCTION public.user_firm_ids(), public.firm_managed_user_ids(), public.firm_peer_user_ids(), public.is_firm_approver() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.user_firm_ids(), public.firm_managed_user_ids(), public.firm_peer_user_ids(), public.is_firm_approver() TO authenticated, service_role;

CREATE POLICY "Members read their firms" ON public.firms FOR SELECT TO authenticated USING (id IN (SELECT public.user_firm_ids()));
CREATE POLICY "Members read firm members" ON public.firm_members FOR SELECT TO authenticated USING (firm_id IN (SELECT public.user_firm_ids()));

-- Firm admins see and manage members' data
CREATE POLICY "Firm admins manage member clients" ON public.clients FOR ALL TO authenticated
  USING (created_by IN (SELECT public.firm_managed_user_ids())) WITH CHECK (created_by IN (SELECT public.firm_managed_user_ids()));
CREATE POLICY "Firm members read firm clients" ON public.clients FOR SELECT TO authenticated
  USING (created_by IN (SELECT public.firm_peer_user_ids()));
CREATE POLICY "Firm admins manage member time entries" ON public.time_entries FOR ALL TO authenticated
  USING (created_by IN (SELECT public.firm_managed_user_ids())) WITH CHECK (created_by IN (SELECT public.firm_managed_user_ids()));
CREATE POLICY "Firm admins manage member expenses" ON public.expenses FOR ALL TO authenticated
  USING (created_by IN (SELECT public.firm_managed_user_ids())) WITH CHECK (created_by IN (SELECT public.firm_managed_user_ids()));
CREATE POLICY "Firm admins manage member invoices" ON public.invoices FOR ALL TO authenticated
  USING (created_by IN (SELECT public.firm_managed_user_ids())) WITH CHECK (created_by IN (SELECT public.firm_managed_user_ids()));
CREATE POLICY "Firm admins manage member invoice lines" ON public.invoice_lines FOR ALL TO authenticated
  USING (invoice_id IN (SELECT id FROM public.invoices WHERE created_by IN (SELECT public.firm_managed_user_ids())))
  WITH CHECK (invoice_id IN (SELECT id FROM public.invoices WHERE created_by IN (SELECT public.firm_managed_user_ids())));
CREATE POLICY "Firm admins manage member deadlines" ON public.deadlines FOR ALL TO authenticated
  USING (created_by IN (SELECT public.firm_managed_user_ids())) WITH CHECK (created_by IN (SELECT public.firm_managed_user_ids()));
CREATE POLICY "Firm admins read member flat fees" ON public.client_flat_fees FOR SELECT TO authenticated
  USING (created_by IN (SELECT public.firm_managed_user_ids()));
CREATE POLICY "Firm admins read member profiles" ON public.profiles FOR SELECT TO authenticated
  USING (user_id IN (SELECT public.firm_peer_user_ids()));

-- Approval: firm admins approve everyone's hours; collaborators never
CREATE OR REPLACE FUNCTION public.guard_time_entry_approval()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.approval_status = 'approved' AND (TG_OP = 'INSERT' OR OLD.approval_status IS DISTINCT FROM 'approved') THEN
    IF auth.uid() IS NOT NULL AND NOT public.is_firm_approver() THEN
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

CREATE TABLE public.monthly_closings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_by uuid NOT NULL,
  period text NOT NULL CHECK (period ~ '^\d{4}-\d{2}$'),
  snapshot jsonb NOT NULL,
  closed_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (created_by, period)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.monthly_closings TO authenticated;
GRANT ALL ON public.monthly_closings TO service_role;
ALTER TABLE public.monthly_closings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Firm reads closings" ON public.monthly_closings FOR SELECT TO authenticated USING (created_by IN (SELECT public.firm_peer_user_ids()));
CREATE POLICY "Approvers write closings" ON public.monthly_closings FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = created_by AND (select public.is_firm_approver()));
CREATE POLICY "Approvers update closings" ON public.monthly_closings FOR UPDATE TO authenticated USING ((select auth.uid()) = created_by AND (select public.is_firm_approver())) WITH CHECK ((select auth.uid()) = created_by);
CREATE POLICY "Approvers delete closings" ON public.monthly_closings FOR DELETE TO authenticated USING ((select auth.uid()) = created_by AND (select public.is_firm_approver()));

ALTER TABLE public.vat_submissions
  ADD COLUMN IF NOT EXISTS kind text NOT NULL DEFAULT 'vat' CHECK (kind IN ('vat','va')),
  ADD COLUMN IF NOT EXISTS amount_due numeric,
  ADD COLUMN IF NOT EXISTS spf_iban text,
  ADD COLUMN IF NOT EXISTS spf_bic text;
ALTER TABLE public.company_profiles
  ADD COLUMN IF NOT EXISTS spf_va_iban text DEFAULT 'BE61679200400617',
  ADD COLUMN IF NOT EXISTS spf_va_bic text DEFAULT 'PCHQBEBB';
ALTER TABLE public.clients ADD COLUMN IF NOT EXISTS va_payment_reference text;