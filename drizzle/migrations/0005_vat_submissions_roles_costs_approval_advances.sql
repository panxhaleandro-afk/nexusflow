ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'partner';
ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'manager';
ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'collaborator';

ALTER TABLE public.company_profiles
  ADD COLUMN IF NOT EXISTS spf_vat_iban text DEFAULT 'BE39679200229319',
  ADD COLUMN IF NOT EXISTS spf_vat_bic text DEFAULT 'PCHQBEBB';

ALTER TABLE public.clients
  ADD COLUMN IF NOT EXISTS preferred_language text NOT NULL DEFAULT 'fr',
  ADD COLUMN IF NOT EXISTS vat_payment_reference text;

CREATE TABLE public.vat_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_by uuid NOT NULL,
  client_id uuid NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  deadline_id uuid REFERENCES public.deadlines(id) ON DELETE SET NULL,
  period text,
  case_71 numeric NOT NULL DEFAULT 0,
  case_72 numeric NOT NULL DEFAULT 0,
  ogm text,
  payment_due_date date,
  source_format text NOT NULL DEFAULT 'pdf',
  source_document_id uuid REFERENCES public.documents(id) ON DELETE SET NULL,
  email_subject text,
  email_sent_at timestamptz,
  language text NOT NULL DEFAULT 'fr',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX vat_submissions_owner_idx ON public.vat_submissions (created_by, created_at DESC);
CREATE INDEX vat_submissions_client_idx ON public.vat_submissions (client_id);
CREATE INDEX vat_submissions_deadline_idx ON public.vat_submissions (deadline_id);
CREATE INDEX vat_submissions_doc_idx ON public.vat_submissions (source_document_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.vat_submissions TO authenticated;
GRANT ALL ON public.vat_submissions TO service_role;
ALTER TABLE public.vat_submissions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners select vat submissions" ON public.vat_submissions FOR SELECT TO authenticated USING ((select auth.uid()) = created_by);
CREATE POLICY "Owners insert vat submissions" ON public.vat_submissions FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = created_by);
CREATE POLICY "Owners update vat submissions" ON public.vat_submissions FOR UPDATE TO authenticated USING ((select auth.uid()) = created_by) WITH CHECK ((select auth.uid()) = created_by);
CREATE POLICY "Owners delete vat submissions" ON public.vat_submissions FOR DELETE TO authenticated USING ((select auth.uid()) = created_by);

CREATE OR REPLACE FUNCTION public.is_collaborator(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role::text = 'collaborator')
$$;
REVOKE EXECUTE ON FUNCTION public.is_collaborator(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.is_collaborator(uuid) TO authenticated, service_role;

CREATE TABLE public.collaborator_cost_rates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_by uuid NOT NULL,
  collaborator_name text NOT NULL,
  collaborator_user_id uuid,
  hourly_cost numeric NOT NULL CHECK (hourly_cost >= 0),
  valid_from date NOT NULL DEFAULT current_date,
  valid_to date,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (valid_to IS NULL OR valid_to >= valid_from)
);
CREATE INDEX collaborator_cost_rates_owner_idx ON public.collaborator_cost_rates (created_by, valid_from DESC);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.collaborator_cost_rates TO authenticated;
GRANT ALL ON public.collaborator_cost_rates TO service_role;
ALTER TABLE public.collaborator_cost_rates ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Non-collaborator owners select cost rates" ON public.collaborator_cost_rates FOR SELECT TO authenticated
  USING ((select auth.uid()) = created_by AND NOT (select public.is_collaborator((select auth.uid()))));
CREATE POLICY "Non-collaborator owners insert cost rates" ON public.collaborator_cost_rates FOR INSERT TO authenticated
  WITH CHECK ((select auth.uid()) = created_by AND NOT (select public.is_collaborator((select auth.uid()))));
CREATE POLICY "Non-collaborator owners update cost rates" ON public.collaborator_cost_rates FOR UPDATE TO authenticated
  USING ((select auth.uid()) = created_by AND NOT (select public.is_collaborator((select auth.uid()))))
  WITH CHECK ((select auth.uid()) = created_by);
CREATE POLICY "Non-collaborator owners delete cost rates" ON public.collaborator_cost_rates FOR DELETE TO authenticated
  USING ((select auth.uid()) = created_by AND NOT (select public.is_collaborator((select auth.uid()))));

ALTER TABLE public.time_entries
  ADD COLUMN IF NOT EXISTS approval_status text NOT NULL DEFAULT 'draft',
  ADD COLUMN IF NOT EXISTS approved_at timestamptz,
  ADD COLUMN IF NOT EXISTS approved_by uuid;
UPDATE public.time_entries SET approval_status = 'approved', approved_at = coalesce(approved_at, now()) WHERE approval_status = 'draft';
ALTER TABLE public.time_entries ADD CONSTRAINT time_entries_approval_status_check CHECK (approval_status IN ('draft','submitted','approved'));
CREATE INDEX IF NOT EXISTS time_entries_approval_idx ON public.time_entries (created_by, approval_status);

CREATE OR REPLACE FUNCTION public.guard_time_entry_approval()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.approval_status = 'approved' AND (TG_OP = 'INSERT' OR OLD.approval_status IS DISTINCT FROM 'approved') THEN
    IF auth.uid() IS NOT NULL AND public.is_collaborator(auth.uid()) THEN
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
CREATE TRIGGER trg_guard_time_entry_approval BEFORE INSERT OR UPDATE OF approval_status ON public.time_entries
  FOR EACH ROW EXECUTE FUNCTION public.guard_time_entry_approval();

ALTER TABLE public.invoices ADD COLUMN IF NOT EXISTS invoice_kind text NOT NULL DEFAULT 'standard';
ALTER TABLE public.invoices ADD CONSTRAINT invoices_invoice_kind_check CHECK (invoice_kind IN ('standard','advance'));
ALTER TABLE public.invoice_lines
  ADD COLUMN IF NOT EXISTS is_advance_deduction boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS advance_origin_id uuid REFERENCES public.invoices(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS invoice_lines_advance_origin_idx ON public.invoice_lines (advance_origin_id);