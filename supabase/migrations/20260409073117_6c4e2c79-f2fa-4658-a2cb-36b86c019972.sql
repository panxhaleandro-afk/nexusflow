
CREATE TABLE public.purchase_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_by uuid NOT NULL,
  client_id uuid NOT NULL,
  po_number text NOT NULL,
  issue_date date NOT NULL DEFAULT CURRENT_DATE,
  validity_date date,
  status text NOT NULL DEFAULT 'draft',
  subtotal numeric NOT NULL DEFAULT 0,
  vat_amount numeric NOT NULL DEFAULT 0,
  total numeric NOT NULL DEFAULT 0,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.purchase_orders ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can manage own purchase orders" ON public.purchase_orders FOR ALL USING (auth.uid() = created_by) WITH CHECK (auth.uid() = created_by);

CREATE TABLE public.purchase_order_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  purchase_order_id uuid NOT NULL REFERENCES public.purchase_orders(id) ON DELETE CASCADE,
  description text NOT NULL,
  quantity numeric NOT NULL DEFAULT 1,
  unit_price numeric NOT NULL DEFAULT 0,
  vat_rate numeric NOT NULL DEFAULT 21,
  line_total numeric NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.purchase_order_lines ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can manage own po lines" ON public.purchase_order_lines FOR ALL
  USING (EXISTS (SELECT 1 FROM purchase_orders WHERE purchase_orders.id = purchase_order_lines.purchase_order_id AND purchase_orders.created_by = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM purchase_orders WHERE purchase_orders.id = purchase_order_lines.purchase_order_id AND purchase_orders.created_by = auth.uid()));

CREATE OR REPLACE FUNCTION public.next_po_number(_user_id uuid)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE current_year text := extract(year from now())::text; last_seq integer;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('po_number_' || _user_id::text));
  SELECT max(CASE WHEN po_number ~ ('^BC-' || current_year || '-\d+$')
    THEN substring(po_number from length('BC-' || current_year || '-') + 1)::integer ELSE 0 END)
  INTO last_seq FROM public.purchase_orders WHERE created_by = _user_id AND po_number LIKE 'BC-' || current_year || '-%';
  last_seq := coalesce(last_seq, 0) + 1;
  RETURN 'BC-' || current_year || '-' || lpad(last_seq::text, 3, '0');
END; $$;

CREATE TRIGGER update_purchase_orders_updated_at BEFORE UPDATE ON public.purchase_orders FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
