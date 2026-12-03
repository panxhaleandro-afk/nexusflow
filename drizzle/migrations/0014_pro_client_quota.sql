CREATE OR REPLACE FUNCTION public.guard_pro_client_quota() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('pro_client_quota'), hashtext(NEW.created_by::text));
  IF EXISTS (SELECT 1 FROM public.subscriptions WHERE user_id = NEW.created_by AND plan = 'pro')
    AND (SELECT count(*) FROM public.clients WHERE created_by = NEW.created_by) >= 35 THEN
    RAISE EXCEPTION 'Limite de 35 clients atteinte pour le plan Pro. Choisissez l’offre Entreprise.';
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.guard_pro_client_quota() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.guard_pro_client_quota() TO authenticated, service_role;
CREATE TRIGGER guard_pro_client_quota BEFORE INSERT ON public.clients FOR EACH ROW EXECUTE FUNCTION public.guard_pro_client_quota();