ALTER TABLE public.aml_assessments
  ADD COLUMN IF NOT EXISTS answers jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS score integer,
  ADD COLUMN IF NOT EXISTS next_review_date date,
  ADD COLUMN IF NOT EXISTS approved_by uuid,
  ADD COLUMN IF NOT EXISTS approved_at timestamptz,
  ADD COLUMN IF NOT EXISTS renewed boolean NOT NULL DEFAULT false;
CREATE INDEX IF NOT EXISTS aml_assessments_client_idx ON public.aml_assessments (client_id, assessment_date desc);
CREATE INDEX IF NOT EXISTS aml_assessments_created_by_idx ON public.aml_assessments (created_by);

CREATE POLICY "Firm admins manage member aml assessments" ON public.aml_assessments FOR ALL TO authenticated
  USING (created_by IN (SELECT public.firm_managed_user_ids())) WITH CHECK (created_by IN (SELECT public.firm_managed_user_ids()));
CREATE POLICY "Firm admins manage member compliance" ON public.client_compliance FOR ALL TO authenticated
  USING (created_by IN (SELECT public.firm_managed_user_ids())) WITH CHECK (created_by IN (SELECT public.firm_managed_user_ids()));
CREATE POLICY "Firm admins manage member kyc documents" ON public.kyc_documents FOR ALL TO authenticated
  USING (created_by IN (SELECT public.firm_managed_user_ids())) WITH CHECK (created_by IN (SELECT public.firm_managed_user_ids()));
CREATE POLICY "Firm admins manage member gdpr requests" ON public.gdpr_data_requests FOR ALL TO authenticated
  USING (created_by IN (SELECT public.firm_managed_user_ids())) WITH CHECK (created_by IN (SELECT public.firm_managed_user_ids()));
GRANT SELECT, INSERT, UPDATE, DELETE ON public.aml_assessments, public.client_compliance, public.kyc_documents, public.gdpr_data_requests, public.ubo_records TO authenticated;
GRANT ALL ON public.aml_assessments TO service_role;