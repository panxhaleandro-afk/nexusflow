
-- Add new columns to client_compliance
ALTER TABLE public.client_compliance
  ADD COLUMN IF NOT EXISTS next_review_date date,
  ADD COLUMN IF NOT EXISTS pep_status boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS source_of_funds text,
  ADD COLUMN IF NOT EXISTS data_retention_reviewed boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS retention_expiry_date date,
  ADD COLUMN IF NOT EXISTS privacy_notice_sent boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS privacy_notice_date date;

-- KYC Documents
CREATE TABLE public.kyc_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  created_by uuid NOT NULL,
  document_type text NOT NULL,
  reference text,
  file_path text,
  upload_date date DEFAULT CURRENT_DATE,
  expiry_date date,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.kyc_documents ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can manage own kyc documents" ON public.kyc_documents FOR ALL USING (auth.uid() = created_by) WITH CHECK (auth.uid() = created_by);
CREATE TRIGGER update_kyc_documents_updated_at BEFORE UPDATE ON public.kyc_documents FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- UBO Records
CREATE TABLE public.ubo_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  created_by uuid NOT NULL,
  full_name text NOT NULL,
  nationality text,
  ownership_percentage numeric(5,2),
  verification_status text NOT NULL DEFAULT 'unverified',
  date_of_birth date,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.ubo_records ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can manage own ubo records" ON public.ubo_records FOR ALL USING (auth.uid() = created_by) WITH CHECK (auth.uid() = created_by);
CREATE TRIGGER update_ubo_records_updated_at BEFORE UPDATE ON public.ubo_records FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- AML Assessments
CREATE TABLE public.aml_assessments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  created_by uuid NOT NULL,
  assessment_date date NOT NULL DEFAULT CURRENT_DATE,
  pep_status boolean DEFAULT false,
  high_risk_country boolean DEFAULT false,
  complex_structure boolean DEFAULT false,
  cash_intensive boolean DEFAULT false,
  source_of_funds text,
  business_activity text,
  overall_risk text NOT NULL DEFAULT 'low',
  assessor_notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.aml_assessments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can manage own aml assessments" ON public.aml_assessments FOR ALL USING (auth.uid() = created_by) WITH CHECK (auth.uid() = created_by);
CREATE TRIGGER update_aml_assessments_updated_at BEFORE UPDATE ON public.aml_assessments FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Client Acceptance
CREATE TABLE public.client_acceptance (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  created_by uuid NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  reviewed_by uuid,
  review_date date,
  conditions text,
  rejection_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.client_acceptance ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can manage own client acceptance" ON public.client_acceptance FOR ALL USING (auth.uid() = created_by) WITH CHECK (auth.uid() = created_by);
CREATE TRIGGER update_client_acceptance_updated_at BEFORE UPDATE ON public.client_acceptance FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- GDPR Data Requests
CREATE TABLE public.gdpr_data_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  created_by uuid NOT NULL,
  request_type text NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  request_date date NOT NULL DEFAULT CURRENT_DATE,
  completion_date date,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.gdpr_data_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can manage own gdpr requests" ON public.gdpr_data_requests FOR ALL USING (auth.uid() = created_by) WITH CHECK (auth.uid() = created_by);
CREATE TRIGGER update_gdpr_data_requests_updated_at BEFORE UPDATE ON public.gdpr_data_requests FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Audit Log
CREATE TABLE public.audit_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  action text NOT NULL,
  table_name text,
  record_id uuid,
  details jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.audit_log ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can view own audit logs" ON public.audit_log FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert audit logs" ON public.audit_log FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Storage bucket for KYC documents
INSERT INTO storage.buckets (id, name, public) VALUES ('kyc-documents', 'kyc-documents', false);

-- Storage RLS: users can manage their own uploads
CREATE POLICY "Users can upload kyc documents" ON storage.objects FOR INSERT WITH CHECK (bucket_id = 'kyc-documents' AND auth.role() = 'authenticated');
CREATE POLICY "Users can view kyc documents" ON storage.objects FOR SELECT USING (bucket_id = 'kyc-documents' AND auth.role() = 'authenticated');
CREATE POLICY "Users can delete own kyc documents" ON storage.objects FOR DELETE USING (bucket_id = 'kyc-documents' AND auth.uid()::text = (storage.foldername(name))[1]);
