CREATE OR REPLACE FUNCTION public.assign_role(_target uuid, _role app_role)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Only admins can assign roles';
  END IF;
  DELETE FROM public.user_roles WHERE user_id = _target AND role <> _role;
  INSERT INTO public.user_roles (user_id, role) VALUES (_target, _role)
  ON CONFLICT (user_id, role) DO NOTHING;
END; $function$;