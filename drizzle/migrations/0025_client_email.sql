-- 1. The domain a firm sends from: one per firm owner (a person without a firm is their own owner).
-- Written only by edge functions, because "verified" must come from the mail service.
CREATE TABLE public.email_senders (
  owner_id uuid PRIMARY KEY,
  domain text NOT NULL UNIQUE,
  from_email text NOT NULL,
  provider_id text UNIQUE,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'verified', 'failed')),
  records jsonb NOT NULL DEFAULT '[]',
  checked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.email_senders ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.email_senders FROM anon, authenticated;
GRANT SELECT ON public.email_senders TO authenticated;
GRANT ALL ON public.email_senders TO service_role;
CREATE POLICY "Firm reads its sender" ON public.email_senders FOR SELECT TO authenticated
  USING (owner_id IN (SELECT public.firm_peer_user_ids()));
CREATE POLICY "Require second factor" ON public.email_senders AS RESTRICTIVE FOR ALL TO authenticated
  USING ((SELECT public.mfa_satisfied())) WITH CHECK ((SELECT public.mfa_satisfied()));

-- 2. One daily counter per firm.
CREATE TABLE public.email_usage (
  owner_id uuid NOT NULL,
  day date NOT NULL,
  mails integer NOT NULL DEFAULT 0,
  PRIMARY KEY (owner_id, day)
);
ALTER TABLE public.email_usage ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.email_usage FROM anon, authenticated;
GRANT ALL ON public.email_usage TO service_role;
CREATE POLICY "Require second factor" ON public.email_usage AS RESTRICTIVE FOR ALL TO authenticated
  USING ((SELECT public.mfa_satisfied())) WITH CHECK ((SELECT public.mfa_satisfied()));
CREATE OR REPLACE FUNCTION public.consume_email_quota(_owner uuid, _limit integer)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF _limit < 1 THEN RETURN false; END IF;
  INSERT INTO public.email_usage AS u (owner_id, day, mails)
  VALUES (_owner, (now() AT TIME ZONE 'Europe/Brussels')::date, 1)
  ON CONFLICT (owner_id, day) DO UPDATE SET mails = u.mails + 1 WHERE u.mails < _limit;
  RETURN FOUND;
END; $$;
REVOKE ALL ON FUNCTION public.consume_email_quota(uuid, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_email_quota(uuid, integer) TO service_role;

-- 3. What is known about each e-mail. Until now opening the user's own mail program was logged as sent, so
-- older rows only say "recorded". opened: handed to the user's mail program; confirmed: the user says it was sent.
ALTER TABLE public.client_correspondence
  ADD COLUMN status text NOT NULL DEFAULT 'recorded'
    CHECK (status IN ('recorded', 'opened', 'confirmed', 'sending', 'sent', 'delivered', 'bounced', 'complained', 'failed')),
  ADD COLUMN error text,
  ADD COLUMN provider_id text,
  ADD COLUMN request_id uuid UNIQUE,
  ADD COLUMN document_id uuid REFERENCES public.documents(id) ON DELETE SET NULL,
  ADD COLUMN vat_submission_id uuid REFERENCES public.vat_submissions(id) ON DELETE SET NULL;
ALTER TABLE public.client_correspondence ALTER COLUMN status SET DEFAULT 'opened';
CREATE INDEX IF NOT EXISTS client_correspondence_client_idx ON public.client_correspondence (client_id, sent_at DESC);

-- 4. Users log only what their own mail program did; everything else is written by the server.
CREATE OR REPLACE FUNCTION public.guard_correspondence()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  links text[] := ARRAY['template_id', 'deadline_id', 'document_id', 'vat_submission_id'];
  confirms boolean;
BEGIN
  IF auth.uid() IS NULL THEN RETURN NEW; END IF;
  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'opened' OR NEW.provider_id IS NOT NULL OR NEW.request_id IS NOT NULL OR NEW.error IS NOT NULL THEN
      RAISE EXCEPTION 'Seul le serveur peut enregistrer un e-mail comme envoyé' USING ERRCODE = 'insufficient_privilege';
    END IF;
    IF NEW.vat_submission_id IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM public.vat_submissions v WHERE v.id = NEW.vat_submission_id AND v.client_id = NEW.client_id AND v.created_by = auth.uid()) THEN
      RAISE EXCEPTION 'Déclaration introuvable pour ce client' USING ERRCODE = 'insufficient_privilege';
    END IF;
    NEW.sent_at := now();
    RETURN NEW;
  END IF;
  confirms := OLD.status = 'opened' AND NEW.status = 'confirmed';
  -- A link may only be emptied, which happens when the linked row is deleted.
  IF (to_jsonb(NEW) - links - 'status' - 'sent_at') IS DISTINCT FROM (to_jsonb(OLD) - links - 'status' - 'sent_at')
     OR (NOT confirms AND (NEW.status, NEW.sent_at) IS DISTINCT FROM (OLD.status, OLD.sent_at))
     OR (NEW.template_id IS NOT NULL AND NEW.template_id IS DISTINCT FROM OLD.template_id)
     OR (NEW.deadline_id IS NOT NULL AND NEW.deadline_id IS DISTINCT FROM OLD.deadline_id)
     OR (NEW.document_id IS NOT NULL AND NEW.document_id IS DISTINCT FROM OLD.document_id)
     OR (NEW.vat_submission_id IS NOT NULL AND NEW.vat_submission_id IS DISTINCT FROM OLD.vat_submission_id) THEN
    RAISE EXCEPTION 'Un e-mail enregistré ne peut pas être modifié' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF confirms THEN NEW.sent_at := now(); END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER trg_guard_correspondence BEFORE INSERT OR UPDATE ON public.client_correspondence
  FOR EACH ROW EXECUTE FUNCTION public.guard_correspondence();
CREATE TRIGGER trg_guard_client_reference BEFORE INSERT OR UPDATE OF client_id ON public.client_correspondence
  FOR EACH ROW EXECUTE FUNCTION public.guard_client_reference();

DROP POLICY IF EXISTS "Users can manage own correspondence" ON public.client_correspondence;
CREATE POLICY "Author and firm managers read correspondence" ON public.client_correspondence FOR SELECT TO authenticated
  USING (created_by IN (SELECT public.firm_managed_user_ids()));
CREATE POLICY "Authors log correspondence" ON public.client_correspondence FOR INSERT TO authenticated
  WITH CHECK (created_by = (SELECT auth.uid()));
CREATE POLICY "Authors confirm correspondence" ON public.client_correspondence FOR UPDATE TO authenticated
  USING (created_by = (SELECT auth.uid())) WITH CHECK (created_by = (SELECT auth.uid()));
CREATE POLICY "Authors delete unsent correspondence" ON public.client_correspondence FOR DELETE TO authenticated
  USING (created_by = (SELECT auth.uid()) AND status IN ('recorded', 'opened', 'failed'));

-- 5. A VAT return counts as sent, and its deadline as done, only once its e-mail really left.
CREATE OR REPLACE FUNCTION public.complete_vat_email()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE done_deadline uuid;
BEGIN
  UPDATE public.vat_submissions SET email_sent_at = coalesce(email_sent_at, now())
    WHERE id = NEW.vat_submission_id AND client_id = NEW.client_id AND created_by = NEW.created_by
    RETURNING deadline_id INTO done_deadline;
  UPDATE public.deadlines SET status = 'completed', completed_at = now()
    WHERE id = done_deadline AND client_id = NEW.client_id AND status IN ('pending', 'in_progress', 'documents_received');
  RETURN NULL;
END; $$;
CREATE TRIGGER trg_complete_vat_email AFTER INSERT OR UPDATE OF status ON public.client_correspondence
  FOR EACH ROW WHEN (NEW.vat_submission_id IS NOT NULL AND NEW.status IN ('sent', 'delivered', 'confirmed'))
  EXECUTE FUNCTION public.complete_vat_email();
REVOKE ALL ON FUNCTION public.guard_correspondence(), public.complete_vat_email() FROM PUBLIC, anon, authenticated;
