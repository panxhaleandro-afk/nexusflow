ALTER TABLE public.clients ADD COLUMN billing_client_id uuid REFERENCES public.clients(id) ON DELETE SET NULL;
CREATE INDEX clients_billing_client_id_idx ON public.clients(billing_client_id);
ALTER TABLE public.clients ADD CONSTRAINT clients_no_self_billing CHECK (billing_client_id IS NULL OR billing_client_id <> id);
CREATE OR REPLACE FUNCTION public.guard_client_billing_entity() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE target public.clients%ROWTYPE;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('client_billing_entity'));
  IF NEW.billing_client_id IS NOT NULL THEN
    SELECT * INTO target FROM public.clients WHERE id = NEW.billing_client_id;
    IF NOT FOUND OR target.client_type <> 'business' OR target.billing_client_id IS NOT NULL THEN
      RAISE EXCEPTION 'La destination doit être une société accessible qui facture en son propre nom.';
    END IF;
    IF target.created_by <> NEW.created_by AND NOT (
      target.created_by IN (SELECT public.firm_managed_user_ids()) AND NEW.created_by IN (SELECT public.firm_managed_user_ids())
    ) THEN RAISE EXCEPTION 'La société de facturation doit appartenir au même cabinet.'; END IF;
    IF EXISTS (SELECT 1 FROM public.clients WHERE billing_client_id = NEW.id) THEN
      RAISE EXCEPTION 'Cette société reçoit déjà la facturation d’autres dossiers.';
    END IF;
  END IF;
  IF NEW.client_type <> 'business' AND EXISTS (SELECT 1 FROM public.clients WHERE billing_client_id = NEW.id) THEN
    RAISE EXCEPTION 'Cette société est la destination de facturation d’autres dossiers.';
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.guard_client_billing_entity() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.guard_client_billing_entity() TO authenticated, service_role;
CREATE TRIGGER guard_client_billing_entity BEFORE INSERT OR UPDATE OF billing_client_id, client_type ON public.clients FOR EACH ROW EXECUTE FUNCTION public.guard_client_billing_entity();