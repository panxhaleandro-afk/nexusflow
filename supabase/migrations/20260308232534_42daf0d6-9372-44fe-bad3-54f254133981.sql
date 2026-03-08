
-- Create expenses table
CREATE TABLE public.expenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_by uuid NOT NULL,
  client_id uuid REFERENCES public.clients(id),
  category text NOT NULL DEFAULT 'general',
  description text,
  amount numeric NOT NULL DEFAULT 0,
  vat_amount numeric DEFAULT 0,
  expense_date date NOT NULL DEFAULT CURRENT_DATE,
  document_path text,
  document_name text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage own expenses" ON public.expenses
  FOR ALL TO authenticated
  USING (auth.uid() = created_by)
  WITH CHECK (auth.uid() = created_by);

-- Create trigger for updated_at
CREATE TRIGGER update_expenses_updated_at
  BEFORE UPDATE ON public.expenses
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- Create storage bucket for expense documents
INSERT INTO storage.buckets (id, name, public) VALUES ('expense-documents', 'expense-documents', false);

-- Storage RLS policies
CREATE POLICY "Users can upload expense docs" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'expense-documents' AND (storage.foldername(name))[1] = auth.uid()::text);

CREATE POLICY "Users can view own expense docs" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'expense-documents' AND (storage.foldername(name))[1] = auth.uid()::text);

CREATE POLICY "Users can delete own expense docs" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'expense-documents' AND (storage.foldername(name))[1] = auth.uid()::text);
