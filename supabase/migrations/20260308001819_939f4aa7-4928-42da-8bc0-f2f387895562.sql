
-- Create deadline priority and status enums
CREATE TYPE public.deadline_priority AS ENUM ('low', 'medium', 'high', 'urgent');
CREATE TYPE public.deadline_status AS ENUM ('pending', 'in_progress', 'completed', 'overdue');
CREATE TYPE public.deadline_category AS ENUM ('vat_return', 'income_tax', 'corporate_tax', 'annual_accounts', 'payroll', 'social_contributions', 'advance_payment', 'other');

-- Deadlines table
CREATE TABLE public.deadlines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  client_id UUID REFERENCES public.clients(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT,
  category deadline_category NOT NULL DEFAULT 'other',
  priority deadline_priority NOT NULL DEFAULT 'medium',
  status deadline_status NOT NULL DEFAULT 'pending',
  due_date DATE NOT NULL,
  completed_at TIMESTAMPTZ,
  recurring BOOLEAN DEFAULT false,
  recurrence_interval TEXT, -- e.g. 'monthly', 'quarterly', 'yearly'
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.deadlines ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage own deadlines" ON public.deadlines
  FOR ALL USING (auth.uid() = created_by)
  WITH CHECK (auth.uid() = created_by);

CREATE TRIGGER update_deadlines_updated_at BEFORE UPDATE ON public.deadlines
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
