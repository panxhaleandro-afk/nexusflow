
-- Email templates table
CREATE TABLE public.email_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  subject_template text NOT NULL,
  body_template text NOT NULL,
  category text NOT NULL DEFAULT 'general',
  language text NOT NULL DEFAULT 'nl',
  is_system boolean NOT NULL DEFAULT false,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.email_templates ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage own email templates"
  ON public.email_templates FOR ALL
  TO authenticated
  USING (auth.uid() = created_by OR is_system = true)
  WITH CHECK (auth.uid() = created_by);

CREATE TRIGGER update_email_templates_updated_at
  BEFORE UPDATE ON public.email_templates
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Client correspondence table (sent emails log)
CREATE TABLE public.client_correspondence (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  template_id uuid REFERENCES public.email_templates(id) ON DELETE SET NULL,
  subject text NOT NULL,
  body text NOT NULL,
  recipient_email text,
  sent_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid NOT NULL,
  deadline_id uuid REFERENCES public.deadlines(id) ON DELETE SET NULL
);

ALTER TABLE public.client_correspondence ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage own correspondence"
  ON public.client_correspondence FOR ALL
  TO authenticated
  USING (auth.uid() = created_by)
  WITH CHECK (auth.uid() = created_by);
