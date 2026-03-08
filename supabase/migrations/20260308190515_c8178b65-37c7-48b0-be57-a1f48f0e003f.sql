CREATE TABLE public.pdf_parse_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  deadline_id uuid REFERENCES public.deadlines(id) ON DELETE CASCADE NOT NULL,
  created_by uuid NOT NULL,
  status text NOT NULL DEFAULT 'processing',
  result jsonb,
  error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.pdf_parse_jobs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage own pdf parse jobs"
  ON public.pdf_parse_jobs
  FOR ALL
  TO authenticated
  USING (auth.uid() = created_by)
  WITH CHECK (auth.uid() = created_by);
