
-- New enums
CREATE TYPE public.contact_role AS ENUM ('director', 'ubo', 'finance', 'admin', 'other');
CREATE TYPE public.task_status AS ENUM ('todo', 'in_progress', 'done', 'blocked');
CREATE TYPE public.invoice_status AS ENUM ('draft', 'sent', 'paid', 'cancelled');

-- 1. contact_persons
CREATE TABLE public.contact_persons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  created_by uuid NOT NULL,
  full_name text NOT NULL,
  email text,
  phone text,
  role contact_role NOT NULL DEFAULT 'other',
  is_primary boolean NOT NULL DEFAULT false,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.contact_persons ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can manage own contact persons" ON public.contact_persons FOR ALL USING (auth.uid() = created_by) WITH CHECK (auth.uid() = created_by);
CREATE TRIGGER update_contact_persons_updated_at BEFORE UPDATE ON public.contact_persons FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 2. obligation_types
CREATE TABLE public.obligation_types (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_by uuid,
  name text NOT NULL,
  category deadline_category NOT NULL DEFAULT 'other',
  frequency text NOT NULL DEFAULT 'yearly',
  due_day_offset integer NOT NULL DEFAULT 0,
  description text,
  applies_to text NOT NULL DEFAULT 'both',
  is_system boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.obligation_types ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can read system or own obligation types" ON public.obligation_types FOR SELECT USING (is_system = true OR auth.uid() = created_by);
CREATE POLICY "Users can manage own obligation types" ON public.obligation_types FOR INSERT WITH CHECK (auth.uid() = created_by);
CREATE POLICY "Users can update own obligation types" ON public.obligation_types FOR UPDATE USING (auth.uid() = created_by) WITH CHECK (auth.uid() = created_by);
CREATE POLICY "Users can delete own obligation types" ON public.obligation_types FOR DELETE USING (auth.uid() = created_by);

-- 3. tasks
CREATE TABLE public.tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  deadline_id uuid REFERENCES public.deadlines(id) ON DELETE CASCADE,
  client_id uuid REFERENCES public.clients(id) ON DELETE SET NULL,
  created_by uuid NOT NULL,
  assigned_to uuid,
  title text NOT NULL,
  description text,
  status task_status NOT NULL DEFAULT 'todo',
  due_date date,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can manage own tasks" ON public.tasks FOR ALL USING (auth.uid() = created_by) WITH CHECK (auth.uid() = created_by);
CREATE TRIGGER update_tasks_updated_at BEFORE UPDATE ON public.tasks FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 4. invoices
CREATE TABLE public.invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_by uuid NOT NULL,
  client_id uuid NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  invoice_number text NOT NULL UNIQUE,
  issue_date date NOT NULL DEFAULT CURRENT_DATE,
  due_date date,
  status invoice_status NOT NULL DEFAULT 'draft',
  subtotal numeric NOT NULL DEFAULT 0,
  vat_amount numeric NOT NULL DEFAULT 0,
  total numeric NOT NULL DEFAULT 0,
  notes text,
  peppol_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can manage own invoices" ON public.invoices FOR ALL USING (auth.uid() = created_by) WITH CHECK (auth.uid() = created_by);
CREATE TRIGGER update_invoices_updated_at BEFORE UPDATE ON public.invoices FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 5. invoice_lines
CREATE TABLE public.invoice_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id uuid NOT NULL REFERENCES public.invoices(id) ON DELETE CASCADE,
  time_entry_id uuid REFERENCES public.time_entries(id) ON DELETE SET NULL,
  description text NOT NULL,
  quantity numeric NOT NULL DEFAULT 1,
  unit_price numeric NOT NULL DEFAULT 0,
  vat_rate numeric NOT NULL DEFAULT 21,
  line_total numeric NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.invoice_lines ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can manage own invoice lines" ON public.invoice_lines FOR ALL
  USING (EXISTS (SELECT 1 FROM public.invoices WHERE invoices.id = invoice_lines.invoice_id AND invoices.created_by = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.invoices WHERE invoices.id = invoice_lines.invoice_id AND invoices.created_by = auth.uid()));

-- 6. documents
CREATE TABLE public.documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  deadline_id uuid REFERENCES public.deadlines(id) ON DELETE SET NULL,
  created_by uuid NOT NULL,
  file_path text NOT NULL,
  file_name text NOT NULL,
  document_type text NOT NULL DEFAULT 'other',
  tags text[] DEFAULT '{}',
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can manage own documents" ON public.documents FOR ALL USING (auth.uid() = created_by) WITH CHECK (auth.uid() = created_by);

-- ALTER deadlines: add assigned_to and obligation_type_id
ALTER TABLE public.deadlines ADD COLUMN assigned_to uuid;
ALTER TABLE public.deadlines ADD COLUMN obligation_type_id uuid REFERENCES public.obligation_types(id) ON DELETE SET NULL;

-- Seed Belgian obligation types
INSERT INTO public.obligation_types (name, category, frequency, due_day_offset, description, applies_to, is_system) VALUES
  ('Monthly VAT Return', 'vat_return', 'monthly', 20, 'Belgian monthly VAT declaration due by the 20th of the following month', 'business', true),
  ('Quarterly VAT Return', 'vat_return', 'quarterly', 25, 'Belgian quarterly VAT declaration due by the 25th of the month following the quarter', 'business', true),
  ('Annual Client Listing', 'vat_return', 'yearly', 90, 'Annual client listing due by March 31st', 'business', true),
  ('Intra-Community Listing', 'vat_return', 'quarterly', 20, 'IC sales listing due by the 20th of the month following the quarter', 'business', true),
  ('Corporate Tax Return (ISOC)', 'corporate_tax', 'yearly', 0, 'Belgian corporate income tax return', 'business', true),
  ('Personal Income Tax (IPP)', 'income_tax', 'yearly', 0, 'Belgian personal income tax return via Tax-on-web', 'physical_person', true),
  ('Advance Tax Payment Q1', 'advance_payment', 'quarterly', 10, 'First quarterly advance payment due April 10', 'both', true),
  ('Advance Tax Payment Q2', 'advance_payment', 'quarterly', 10, 'Second quarterly advance payment due July 10', 'both', true),
  ('Advance Tax Payment Q3', 'advance_payment', 'quarterly', 10, 'Third quarterly advance payment due October 10', 'both', true),
  ('Advance Tax Payment Q4', 'advance_payment', 'quarterly', 20, 'Fourth quarterly advance payment due December 20', 'both', true),
  ('Annual Accounts Filing', 'annual_accounts', 'yearly', 210, 'Annual accounts must be filed within 7 months of fiscal year end', 'business', true),
  ('Payroll Declarations', 'payroll', 'monthly', 15, 'Monthly payroll tax declarations', 'business', true),
  ('Social Contributions', 'social_contributions', 'quarterly', 0, 'Quarterly social security contributions', 'both', true);

-- Storage bucket for documents
INSERT INTO storage.buckets (id, name, public) VALUES ('client-documents', 'client-documents', false) ON CONFLICT DO NOTHING;
CREATE POLICY "Users can manage own document files" ON storage.objects FOR ALL USING (bucket_id = 'client-documents' AND (storage.foldername(name))[1] = auth.uid()::text) WITH CHECK (bucket_id = 'client-documents' AND (storage.foldername(name))[1] = auth.uid()::text);
