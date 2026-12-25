-- 1. What a firm asks a client for. Users read these tables; only edge functions write them, because the
-- list, the link and the uploaded files must stay consistent.
CREATE TABLE public.document_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  created_by uuid NOT NULL,
  deadline_id uuid REFERENCES public.deadlines(id) ON DELETE SET NULL,
  due_date date NOT NULL,
  language text NOT NULL DEFAULT 'fr' CHECK (language IN ('fr', 'nl', 'en')),
  reminders boolean NOT NULL DEFAULT true,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'complete', 'cancelled')),
  -- Set by note_client_mail once an e-mail about the request really left.
  sent_at timestamptz,
  mails_sent integer NOT NULL DEFAULT 0,
  last_contact_on date,
  reminder_error text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX document_requests_client_idx ON public.document_requests (client_id);
CREATE INDEX document_requests_deadline_idx ON public.document_requests (deadline_id) WHERE deadline_id IS NOT NULL;
CREATE INDEX document_requests_open_idx ON public.document_requests (created_by) WHERE status = 'open';

CREATE TABLE public.document_request_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id uuid NOT NULL REFERENCES public.document_requests(id) ON DELETE CASCADE,
  position integer NOT NULL,
  label text NOT NULL CHECK (length(label) BETWEEN 1 AND 200),
  status text NOT NULL DEFAULT 'missing' CHECK (status IN ('missing', 'received', 'not_available', 'accepted')),
  note text CHECK (length(note) <= 500),        -- from the firm, when it asks again; the client sees it
  client_note text CHECK (length(client_note) <= 500),
  UNIQUE (request_id, position)
);

-- The key of the upload link. Never readable by users: an edge function hands it to those who may see the request.
CREATE TABLE public.document_request_links (
  request_id uuid PRIMARY KEY REFERENCES public.document_requests(id) ON DELETE CASCADE,
  token text NOT NULL UNIQUE CHECK (length(token) >= 43),
  expires_on date NOT NULL
);

ALTER TABLE public.documents ADD COLUMN request_item_id uuid REFERENCES public.document_request_items(id) ON DELETE SET NULL;
CREATE INDEX documents_request_item_idx ON public.documents (request_item_id) WHERE request_item_id IS NOT NULL;
CREATE INDEX documents_request_path_idx ON public.documents (file_path) WHERE request_item_id IS NOT NULL;

-- 2. Status e-mails: one row per client and month once it was sent or skipped, shared by the firm so that two
-- colleagues do not write to the same client.
CREATE TABLE public.client_updates (
  client_id uuid NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  month text NOT NULL CHECK (month ~ '^20\d\d-(0[1-9]|1[0-2])$'),
  state text NOT NULL CHECK (state IN ('sent', 'skipped')),
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (client_id, month)
);
ALTER TABLE public.client_correspondence
  ADD COLUMN document_request_id uuid REFERENCES public.document_requests(id) ON DELETE SET NULL,
  ADD COLUMN status_month text CHECK (status_month ~ '^20\d\d-(0[1-9]|1[0-2])$');
CREATE INDEX client_correspondence_request_idx ON public.client_correspondence (document_request_id) WHERE document_request_id IS NOT NULL;

-- 3. Access: the requester, the colleague who does or wrote the deadline, and firm managers.
ALTER TABLE public.document_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_request_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_request_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.client_updates ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.document_requests, public.document_request_items, public.document_request_links, public.client_updates FROM anon, authenticated;
GRANT SELECT ON public.document_requests, public.document_request_items TO authenticated;
GRANT SELECT, INSERT, DELETE ON public.client_updates TO authenticated;
GRANT ALL ON public.document_requests, public.document_request_items, public.document_request_links, public.client_updates TO service_role;

CREATE POLICY "Those who handle a request read it" ON public.document_requests FOR SELECT TO authenticated
  USING (created_by IN (SELECT public.firm_managed_user_ids())
    OR (created_by IN (SELECT public.firm_peer_user_ids())
      AND deadline_id IN (SELECT d.id FROM public.deadlines d WHERE (SELECT auth.uid()) IN (d.assigned_to, d.created_by))));
CREATE POLICY "Items follow their request" ON public.document_request_items FOR SELECT TO authenticated
  USING (request_id IN (SELECT r.id FROM public.document_requests r));
CREATE POLICY "Received documents follow their request" ON public.documents FOR SELECT TO authenticated
  USING (request_item_id IN (SELECT i.id FROM public.document_request_items i));
CREATE POLICY "Received files follow their document" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'client-documents' AND EXISTS (
    SELECT 1 FROM public.documents d WHERE d.file_path = objects.name AND d.request_item_id IS NOT NULL));

CREATE POLICY "Firm reads client updates" ON public.client_updates FOR SELECT TO authenticated
  USING (client_id IN (SELECT c.id FROM public.clients c));
CREATE POLICY "Firm skips a client update" ON public.client_updates FOR INSERT TO authenticated
  WITH CHECK (state = 'skipped' AND created_by = (SELECT auth.uid()) AND client_id IN (SELECT c.id FROM public.clients c));
CREATE POLICY "Firm takes a skip back" ON public.client_updates FOR DELETE TO authenticated
  USING (state = 'skipped' AND client_id IN (SELECT c.id FROM public.clients c));

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['document_requests', 'document_request_items', 'document_request_links', 'client_updates'] LOOP
    EXECUTE format('CREATE POLICY "Require second factor" ON public.%I AS RESTRICTIVE FOR ALL TO authenticated USING ((SELECT public.mfa_satisfied())) WITH CHECK ((SELECT public.mfa_satisfied()))', t);
  END LOOP;
END $$;

-- 4. The link to a request opens a file to colleagues, so only the server sets it, and the path behind it stays
-- as it is. Otherwise a user could point it at somebody else's file.
CREATE OR REPLACE FUNCTION public.guard_request_document()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR NEW.request_item_id IS NULL THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' THEN
    IF (NEW.request_item_id, NEW.file_path, NEW.created_by, NEW.client_id) IS NOT DISTINCT FROM (OLD.request_item_id, OLD.file_path, OLD.created_by, OLD.client_id) THEN
      RETURN NEW;
    END IF;
  END IF;
  RAISE EXCEPTION 'Un document reçu du client ne peut pas être déplacé' USING ERRCODE = 'insufficient_privilege';
END; $$;
CREATE TRIGGER trg_guard_request_document BEFORE INSERT OR UPDATE ON public.documents
  FOR EACH ROW EXECUTE FUNCTION public.guard_request_document();

-- 5. The same rules for logged e-mails as in 0024, now also for the link to a request.
CREATE OR REPLACE FUNCTION public.guard_correspondence()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  links text[] := ARRAY['template_id', 'deadline_id', 'document_id', 'vat_submission_id', 'document_request_id'];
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
    IF NEW.document_request_id IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM public.document_requests r WHERE r.id = NEW.document_request_id AND r.client_id = NEW.client_id AND r.created_by IN (SELECT public.firm_peer_user_ids())) THEN
      RAISE EXCEPTION 'Demande introuvable pour ce client' USING ERRCODE = 'insufficient_privilege';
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
     OR (NEW.document_request_id IS NOT NULL AND NEW.document_request_id IS DISTINCT FROM OLD.document_request_id)
     OR (NEW.vat_submission_id IS NOT NULL AND NEW.vat_submission_id IS DISTINCT FROM OLD.vat_submission_id) THEN
    RAISE EXCEPTION 'Un e-mail enregistré ne peut pas être modifié' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF confirms THEN NEW.sent_at := now(); END IF;
  RETURN NEW;
END; $$;

-- 6. A request or a status e-mail counts as sent only once its e-mail left; each e-mail counts once.
CREATE OR REPLACE FUNCTION public.note_client_mail()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF OLD.status NOT IN ('recorded', 'opened', 'sending', 'failed') THEN RETURN NULL; END IF;
  END IF;
  UPDATE public.document_requests
    SET sent_at = coalesce(sent_at, now()), mails_sent = mails_sent + 1, last_contact_on = (now() AT TIME ZONE 'Europe/Brussels')::date, reminder_error = NULL
    WHERE id = NEW.document_request_id AND client_id = NEW.client_id;
  IF NEW.status_month IS NOT NULL THEN
    INSERT INTO public.client_updates (client_id, month, state, created_by) VALUES (NEW.client_id, NEW.status_month, 'sent', NEW.created_by)
      ON CONFLICT (client_id, month) DO UPDATE SET state = 'sent', created_by = EXCLUDED.created_by, created_at = now();
  END IF;
  RETURN NULL;
END; $$;
CREATE TRIGGER trg_note_client_mail AFTER INSERT OR UPDATE OF status ON public.client_correspondence
  FOR EACH ROW WHEN ((NEW.document_request_id IS NOT NULL OR NEW.status_month IS NOT NULL) AND NEW.status IN ('sent', 'delivered', 'confirmed'))
  EXECUTE FUNCTION public.note_client_mail();

-- 7. Changes by the server. Each one locks the request, so uploads and decisions cannot cross each other.
CREATE OR REPLACE FUNCTION public.create_document_request(_id uuid, _user uuid, _client uuid, _deadline uuid, _due date, _language text, _reminders boolean, _labels text[], _token text, _expires date)
RETURNS void LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  INSERT INTO public.document_requests (id, client_id, created_by, deadline_id, due_date, language, reminders) VALUES (_id, _client, _user, _deadline, _due, _language, _reminders);
  INSERT INTO public.document_request_items (request_id, position, label) SELECT _id, n, l FROM unnest(_labels) WITH ORDINALITY AS x(l, n);
  IF NOT FOUND THEN RAISE EXCEPTION 'Une demande sans document' USING ERRCODE = 'check_violation'; END IF;
  INSERT INTO public.document_request_links (request_id, token, expires_on) VALUES (_id, _token, _expires);
END; $$;

/* The request behind a working link, locked. Null when the link stopped working. */
CREATE OR REPLACE FUNCTION public.lock_linked_request(_token text)
RETURNS public.document_requests LANGUAGE sql SET search_path = public AS $$
  SELECT r.* FROM public.document_requests r JOIN public.document_request_links l ON l.request_id = r.id
  WHERE l.token = _token AND r.status = 'open' AND l.expires_on >= (now() AT TIME ZONE 'Europe/Brussels')::date FOR UPDATE OF r;
$$;

CREATE OR REPLACE FUNCTION public.register_client_upload(_token text, _item uuid, _path text, _name text)
RETURNS text LANGUAGE plpgsql SET search_path = public AS $$
DECLARE r public.document_requests := public.lock_linked_request(_token); current text;
BEGIN
  IF r.id IS NULL THEN RETURN 'closed'; END IF;
  SELECT i.status INTO current FROM public.document_request_items i WHERE i.id = _item AND i.request_id = r.id;
  IF current IS NULL THEN RETURN 'closed'; END IF;
  IF current = 'accepted' THEN RETURN 'accepted'; END IF;
  IF (SELECT count(*) FROM public.documents d JOIN public.document_request_items i ON i.id = d.request_item_id WHERE i.request_id = r.id) >= 50 THEN RETURN 'full'; END IF;
  INSERT INTO public.documents (client_id, deadline_id, created_by, file_path, file_name, document_type, status, request_item_id)
    VALUES (r.client_id, r.deadline_id, r.created_by, _path, _name, 'other', 'filed', _item);
  UPDATE public.document_request_items SET status = 'received', client_note = NULL WHERE id = _item;
  RETURN 'ok';
END; $$;

CREATE OR REPLACE FUNCTION public.client_has_no_document(_token text, _item uuid, _note text)
RETURNS text LANGUAGE plpgsql SET search_path = public AS $$
DECLARE r public.document_requests := public.lock_linked_request(_token);
BEGIN
  IF r.id IS NULL THEN RETURN 'closed'; END IF;
  UPDATE public.document_request_items SET status = 'not_available', client_note = _note WHERE id = _item AND request_id = r.id AND status IN ('missing', 'not_available');
  RETURN CASE WHEN FOUND THEN 'ok' ELSE 'accepted' END;
END; $$;

CREATE OR REPLACE FUNCTION public.review_request_item(_item uuid, _accept boolean, _note text)
RETURNS text LANGUAGE plpgsql SET search_path = public AS $$
DECLARE r public.document_requests;
BEGIN
  SELECT q.* INTO r FROM public.document_requests q WHERE q.id = (SELECT i.request_id FROM public.document_request_items i WHERE i.id = _item) FOR UPDATE;
  IF r.id IS NULL OR r.status <> 'open' THEN RETURN 'closed'; END IF;
  UPDATE public.document_request_items SET status = CASE WHEN _accept THEN 'accepted' ELSE 'missing' END, note = CASE WHEN _accept THEN note ELSE _note END WHERE id = _item;
  IF NOT _accept OR EXISTS (SELECT 1 FROM public.document_request_items i WHERE i.request_id = r.id AND i.status <> 'accepted') THEN RETURN 'ok'; END IF;
  UPDATE public.document_requests SET status = 'complete', reminder_error = NULL WHERE id = r.id;
  UPDATE public.deadlines SET status = 'documents_received' WHERE id = r.deadline_id AND client_id = r.client_id AND status IN ('pending', 'documents_requested', 'in_progress');
  RETURN 'complete';
END; $$;

REVOKE ALL ON FUNCTION public.guard_request_document(), public.note_client_mail(),
  public.create_document_request(uuid, uuid, uuid, uuid, date, text, boolean, text[], text, date), public.lock_linked_request(text),
  public.register_client_upload(text, uuid, text, text), public.client_has_no_document(text, uuid, text), public.review_request_item(uuid, boolean, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_document_request(uuid, uuid, uuid, uuid, date, text, boolean, text[], text, date), public.lock_linked_request(text),
  public.register_client_upload(text, uuid, text, text), public.client_has_no_document(text, uuid, text), public.review_request_item(uuid, boolean, text) TO service_role;
