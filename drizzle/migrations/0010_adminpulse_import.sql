CREATE TABLE public.adminpulse_import_records (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL,
 kind text NOT NULL CHECK (kind IN ('clients','time','history')),
 source_key text NOT NULL,
 source_id text,
 target_id uuid NOT NULL,
 client_id uuid NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
 original_data jsonb NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (user_id, source_key)
);
GRANT SELECT, INSERT, UPDATE ON public.adminpulse_import_records TO authenticated;
GRANT ALL ON public.adminpulse_import_records TO service_role;
ALTER TABLE public.adminpulse_import_records ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners read import records" ON public.adminpulse_import_records FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));
CREATE POLICY "Owners create import records" ON public.adminpulse_import_records FOR INSERT TO authenticated WITH CHECK (user_id = (SELECT auth.uid()) AND client_id IN (SELECT id FROM public.clients WHERE created_by IN (SELECT public.firm_managed_user_ids())));
CREATE POLICY "Owners update import records" ON public.adminpulse_import_records FOR UPDATE TO authenticated USING (user_id = (SELECT auth.uid())) WITH CHECK (user_id = (SELECT auth.uid()) AND client_id IN (SELECT id FROM public.clients WHERE created_by IN (SELECT public.firm_managed_user_ids())));
CREATE INDEX adminpulse_client_source_idx ON public.adminpulse_import_records(user_id, kind, source_id);
CREATE TABLE public.adminpulse_import_runs (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL,
 file_name text NOT NULL,
 kind text NOT NULL CHECK (kind IN ('clients','time','history')),
 report jsonb NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.adminpulse_import_runs TO authenticated;
GRANT ALL ON public.adminpulse_import_runs TO service_role;
ALTER TABLE public.adminpulse_import_runs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners read import runs" ON public.adminpulse_import_runs FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));
CREATE POLICY "Owners create import runs" ON public.adminpulse_import_runs FOR INSERT TO authenticated WITH CHECK (user_id = (SELECT auth.uid()));
CREATE INDEX adminpulse_runs_user_idx ON public.adminpulse_import_runs(user_id, created_at DESC);
CREATE OR REPLACE FUNCTION public.import_adminpulse(_kind text, _file_name text, _rows jsonb, _update_existing boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE
 uid uuid := auth.uid(); r jsonb; v jsonb; c uuid; target uuid; matches uuid[]; prior uuid; k text;
 result jsonb := '[]'::jsonb; status text; note text; normalized text; source_ref text; patch public.clients%ROWTYPE;
 plan_data jsonb;
BEGIN
 IF uid IS NULL THEN RAISE EXCEPTION 'Connexion requise' USING ERRCODE = '42501'; END IF;
 IF _kind NOT IN ('clients','time','history') OR jsonb_typeof(_rows) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Import invalide'; END IF;
 IF jsonb_array_length(_rows) > 200 OR length(_file_name) > 255 THEN RAISE EXCEPTION 'Maximum 200 lignes par lot'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('adminpulse:' || uid::text, 0));
 FOR r IN SELECT value FROM jsonb_array_elements(_rows) LOOP
  BEGIN
   c := NULL; target := NULL; prior := NULL; status := 'created'; v := r->'values'; k := r->>'source_key';
   IF k IS NULL OR length(k) > 1000 OR k NOT LIKE _kind || ':%' OR jsonb_typeof(v) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'Référence source invalide'; END IF;
   SELECT target_id, client_id INTO prior, c FROM public.adminpulse_import_records WHERE user_id=uid AND source_key=k;
   IF prior IS NOT NULL AND (_kind <> 'clients' OR NOT _update_existing) THEN
    result := result || jsonb_build_array(jsonb_build_object('record',r->'record','status','skipped','message','Déjà importé','target_id',prior));
    CONTINUE;
   END IF;
   IF c IS NULL THEN
    source_ref := CASE WHEN _kind='clients' THEN v->>'source_id' ELSE v->>'client_ref' END;
    IF nullif(source_ref,'') IS NOT NULL THEN
     SELECT array_agg(DISTINCT client_id) INTO matches FROM public.adminpulse_import_records WHERE user_id=uid AND kind='clients' AND source_id=source_ref;
     IF cardinality(matches)>1 THEN RAISE EXCEPTION 'Identifiant client ambigu'; END IF;
     c := matches[1];
    END IF;
   END IF;
   IF c IS NULL THEN
    normalized := regexp_replace(upper(coalesce(nullif(v->>'vat_number',''),v->>'company_number','')), '[^A-Z0-9]', '', 'g');
    normalized := regexp_replace(normalized, '^BE', '');
    IF normalized<>'' THEN
     SELECT array_agg(id) INTO matches FROM public.clients WHERE created_by IN (SELECT public.firm_managed_user_ids()) AND (regexp_replace(regexp_replace(upper(coalesce(vat_number,'')), '[^A-Z0-9]', '', 'g'), '^BE','')=normalized OR regexp_replace(upper(coalesce(company_number,'')), '[^A-Z0-9]','','g')=normalized);
    ELSE
     SELECT array_agg(id) INTO matches FROM public.clients WHERE created_by IN (SELECT public.firm_managed_user_ids()) AND lower(trim(company_name))=lower(trim(v->>'company_name'));
    END IF;
    IF cardinality(matches)>1 THEN RAISE EXCEPTION 'Plusieurs clients correspondent'; END IF;
    c := matches[1];
   END IF;
   IF c IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.clients WHERE id=c AND created_by IN (SELECT public.firm_managed_user_ids())) THEN RAISE EXCEPTION 'Client inaccessible'; END IF;
   IF _kind='clients' THEN
    IF nullif(trim(v->>'company_name'),'') IS NULL THEN RAISE EXCEPTION 'Nom du client manquant'; END IF;
    SELECT * INTO patch FROM jsonb_populate_record(NULL::public.clients, v - 'id' - 'created_by' - 'client_id' - 'status' - 'is_test_data');
    IF patch.client_type IS NOT NULL AND patch.client_type NOT IN ('business','physical_person') THEN RAISE EXCEPTION 'Type de client invalide'; END IF;
    IF patch.preferred_language IS NOT NULL AND patch.preferred_language NOT IN ('fr','nl','en') THEN RAISE EXCEPTION 'Langue invalide'; END IF;
    IF c IS NULL THEN
     SELECT to_jsonb(s) INTO plan_data FROM public.subscriptions s WHERE user_id=uid;
     IF (coalesce(plan_data->>'plan','freemium')='freemium' OR (plan_data->>'plan'='pro' AND nullif(plan_data->>'trial_ends_at','')::timestamptz < now())) AND (SELECT count(*) FROM public.clients WHERE created_by=uid)>=2 THEN RAISE EXCEPTION 'Limite de 2 clients atteinte : offre Pro requise'; END IF;
     INSERT INTO public.clients(created_by,company_name,vat_number,company_number,email,phone,contact_person,address,postal_code,city,country,client_type,legal_form,vat_frequency,tax_regime,ago_month,payment_delay_days,preferred_language,start_date,date_of_birth,nace_codes,vat_payment_reference,va_payment_reference)
     VALUES(uid,patch.company_name,patch.vat_number,patch.company_number,patch.email,patch.phone,patch.contact_person,patch.address,patch.postal_code,patch.city,coalesce(patch.country,'Belgium'),coalesce(patch.client_type,'business'),patch.legal_form,patch.vat_frequency,patch.tax_regime,patch.ago_month,coalesce(patch.payment_delay_days,30),coalesce(patch.preferred_language,'fr'),patch.start_date,patch.date_of_birth,patch.nace_codes,patch.vat_payment_reference,patch.va_payment_reference) RETURNING id INTO c;
    ELSIF _update_existing THEN
     UPDATE public.clients SET company_name=patch.company_name,
      vat_number=coalesce(nullif(patch.vat_number,''),vat_number), company_number=coalesce(nullif(patch.company_number,''),company_number),
      email=coalesce(nullif(patch.email,''),email), phone=coalesce(nullif(patch.phone,''),phone), contact_person=coalesce(nullif(patch.contact_person,''),contact_person),
      address=coalesce(nullif(patch.address,''),address), postal_code=coalesce(nullif(patch.postal_code,''),postal_code), city=coalesce(nullif(patch.city,''),city), country=coalesce(nullif(patch.country,''),country),
      client_type=coalesce(patch.client_type,client_type), legal_form=coalesce(nullif(patch.legal_form,''),legal_form), vat_frequency=coalesce(patch.vat_frequency,vat_frequency), tax_regime=coalesce(nullif(patch.tax_regime,''),tax_regime),
      ago_month=coalesce(patch.ago_month,ago_month), payment_delay_days=coalesce(patch.payment_delay_days,payment_delay_days), preferred_language=coalesce(patch.preferred_language,preferred_language),
      start_date=coalesce(patch.start_date,start_date),date_of_birth=coalesce(patch.date_of_birth,date_of_birth),nace_codes=coalesce(patch.nace_codes,nace_codes),vat_payment_reference=coalesce(patch.vat_payment_reference,vat_payment_reference),va_payment_reference=coalesce(patch.va_payment_reference,va_payment_reference)
      WHERE id=c;
     status := 'updated';
    ELSE status := 'skipped'; END IF;
    target := c;
   ELSE
    IF c IS NULL THEN RAISE EXCEPTION 'Client introuvable : importez sa fiche d’abord'; END IF;
    IF _kind='time' THEN
     IF nullif(v->>'date','') IS NULL OR coalesce((v->>'duration_minutes')::integer,0) NOT BETWEEN 1 AND 1440 OR coalesce((v->>'hourly_rate')::numeric,0)<0 THEN RAISE EXCEPTION 'Date, durée ou tarif invalide'; END IF;
     note := concat_ws(' · ', nullif(v->>'description',''), CASE WHEN nullif(v->>'category','') IS NOT NULL THEN 'Catégorie AdminPulse : ' || (v->>'category') END, CASE WHEN nullif(v->>'collaborator','') IS NOT NULL THEN 'Collaborateur AdminPulse : ' || (v->>'collaborator') END);
     INSERT INTO public.time_entries(created_by,client_id,date,duration_minutes,description,hourly_rate,billable,invoiced,approval_status)
     VALUES(uid,c,(v->>'date')::date,(v->>'duration_minutes')::integer,note,coalesce((v->>'hourly_rate')::numeric,0),coalesce((v->>'billable')::boolean,true),coalesce((v->>'invoiced')::boolean,false),'draft') RETURNING id INTO target;
    ELSE
     IF nullif(trim(v->>'content'),'') IS NULL THEN RAISE EXCEPTION 'Note historique vide'; END IF;
     note := concat_ws(E'\n','[Historique AdminPulse' || CASE WHEN nullif(v->>'date','') IS NOT NULL THEN ' — ' || (v->>'date') ELSE '' END || ']', CASE WHEN nullif(v->>'collaborator','') IS NOT NULL THEN 'Auteur : ' || (v->>'collaborator') END, v->>'content');
     INSERT INTO public.client_notes(created_by,client_id,content) VALUES(uid,c,note) RETURNING id INTO target;
    END IF;
   END IF;
   INSERT INTO public.adminpulse_import_records(user_id,kind,source_key,source_id,target_id,client_id,original_data) VALUES(uid,_kind,k,v->>'source_id',target,c,v) ON CONFLICT(user_id,source_key) DO UPDATE SET original_data=excluded.original_data,target_id=excluded.target_id,client_id=excluded.client_id;
   result := result || jsonb_build_array(jsonb_build_object('record',r->'record','status',status,'target_id',target));
  EXCEPTION WHEN OTHERS THEN
   result := result || jsonb_build_array(jsonb_build_object('record',r->'record','status','error','message',SQLERRM));
  END;
 END LOOP;
 INSERT INTO public.adminpulse_import_runs(user_id,file_name,kind,report) VALUES(uid,_file_name,_kind,result);
 INSERT INTO public.audit_log(user_id,action,table_name,details) VALUES(uid,'adminpulse_import',CASE _kind WHEN 'clients' THEN 'clients' WHEN 'time' THEN 'time_entries' ELSE 'client_notes' END,jsonb_build_object('file_name',_file_name,'kind',_kind,'rows',jsonb_array_length(_rows)));
 RETURN result;
END; $$;
REVOKE ALL ON FUNCTION public.import_adminpulse(text,text,jsonb,boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.import_adminpulse(text,text,jsonb,boolean) TO authenticated;
