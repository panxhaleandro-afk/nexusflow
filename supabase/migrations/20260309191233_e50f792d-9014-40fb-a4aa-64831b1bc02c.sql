
CREATE TABLE public.credit_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id uuid REFERENCES public.invoices(id) NOT NULL,
  credit_note_number text NOT NULL,
  issue_date date NOT NULL DEFAULT CURRENT_DATE,
  reason text,
  subtotal numeric NOT NULL DEFAULT 0,
  vat_amount numeric NOT NULL DEFAULT 0,
  total numeric NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'draft',
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.credit_note_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  credit_note_id uuid REFERENCES public.credit_notes(id) ON DELETE CASCADE NOT NULL,
  description text NOT NULL,
  quantity numeric NOT NULL DEFAULT 1,
  unit_price numeric NOT NULL DEFAULT 0,
  vat_rate numeric NOT NULL DEFAULT 21,
  line_total numeric NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.credit_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.credit_note_lines ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage own credit notes" ON public.credit_notes
  FOR ALL TO public
  USING (auth.uid() = created_by)
  WITH CHECK (auth.uid() = created_by);

CREATE POLICY "Users can manage own credit note lines" ON public.credit_note_lines
  FOR ALL TO public
  USING (EXISTS (SELECT 1 FROM public.credit_notes WHERE credit_notes.id = credit_note_lines.credit_note_id AND credit_notes.created_by = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.credit_notes WHERE credit_notes.id = credit_note_lines.credit_note_id AND credit_notes.created_by = auth.uid()));

CREATE TRIGGER update_credit_notes_updated_at
  BEFORE UPDATE ON public.credit_notes
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE OR REPLACE FUNCTION public.next_credit_note_number(_user_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  current_year text := extract(year from now())::text;
  last_seq integer;
BEGIN
  SELECT max(
    CASE
      WHEN credit_note_number ~ ('^CN-' || current_year || '-\d+$')
      THEN substring(credit_note_number from length('CN-' || current_year || '-') + 1)::integer
      ELSE 0
    END
  )
  INTO last_seq
  FROM public.credit_notes
  WHERE created_by = _user_id
    AND credit_note_number LIKE 'CN-' || current_year || '-%';

  last_seq := coalesce(last_seq, 0) + 1;
  RETURN 'CN-' || current_year || '-' || lpad(last_seq::text, 3, '0');
END;
$$;
