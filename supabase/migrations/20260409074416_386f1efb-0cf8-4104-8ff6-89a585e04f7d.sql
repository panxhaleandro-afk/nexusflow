
-- Create suppliers table
CREATE TABLE public.suppliers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_by uuid NOT NULL,
  company_name text NOT NULL,
  vat_number text,
  address text,
  postal_code text,
  city text,
  country text DEFAULT 'Belgium',
  contact_person text,
  email text,
  phone text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.suppliers ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage own suppliers" ON public.suppliers
  FOR ALL USING (auth.uid() = created_by)
  WITH CHECK (auth.uid() = created_by);

-- Migrate purchase_orders: drop client_id, add supplier_id
ALTER TABLE public.purchase_orders DROP CONSTRAINT IF EXISTS purchase_orders_client_id_fkey;
ALTER TABLE public.purchase_orders ADD COLUMN supplier_id uuid;
ALTER TABLE public.purchase_orders ALTER COLUMN client_id DROP NOT NULL;
ALTER TABLE public.purchase_orders ADD CONSTRAINT purchase_orders_supplier_id_fkey FOREIGN KEY (supplier_id) REFERENCES public.suppliers(id);
