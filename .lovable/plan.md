

# Ajouter les Bons de Commande (Purchase Orders)

## Objectif
Ajouter la possibilité de créer des bons de commande (BC) dans l'application, avec une structure similaire aux factures mais un cycle de vie propre. Un bon de commande peut ensuite être converti en facture.

## Database

### Migration SQL
```sql
-- Table bons de commande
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

-- Lignes de bon de commande
CREATE TABLE public.purchase_order_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  purchase_order_id uuid NOT NULL,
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

-- Fonction numéro auto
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
```

## Fichiers à créer

### 1. `src/hooks/usePurchaseOrders.ts`
Hook CRUD identique au pattern `useInvoices.ts` : `usePurchaseOrders`, `useCreatePurchaseOrder`, `useUpdatePurchaseOrder`, `useDeletePurchaseOrder`, `useNextPoNumber`.

### 2. `src/components/PurchaseOrderDialog.tsx`
Dialog de création de BC — même structure que `ManualInvoiceDialog` : sélecteur client, lignes (description, quantité, prix, TVA), notes, totaux, date de validité.

### 3. `src/components/PurchaseOrderPreviewDialog.tsx`
Aperçu du BC similaire à `InvoicePreviewDialog`.

### 4. `src/lib/generatePurchaseOrderPdf.ts`
Générateur PDF basé sur `generateInvoicePdf.ts`, adapté avec le titre "Bon de commande" et le numéro BC.

## Fichiers à modifier

### 5. `src/pages/Invoices.tsx`
- Ajouter un onglet "Bons de commande" dans les Tabs existants
- Table listant les BC avec colonnes : N° BC, Client, Date, Validité, Statut, Total, Actions
- Statuts BC : `draft`, `sent`, `accepted`, `rejected`, `invoiced`
- Bouton "Créer un BC" dans le header
- Action "Convertir en facture" sur les BC acceptés (copie les lignes vers une nouvelle facture)
- Export PDF

## Conversion BC → Facture
Bouton sur chaque BC au statut `accepted` qui crée automatiquement une facture avec les mêmes lignes et passe le BC au statut `invoiced`.

## Résumé technique

| Elément | Détail |
|---------|--------|
| Tables | `purchase_orders`, `purchase_order_lines` |
| RLS | Même pattern owner-based que les factures |
| Numérotation | `BC-2026-001` via `next_po_number()` |
| Statuts | draft → sent → accepted → invoiced (ou rejected) |
| PDF | Basé sur le template facture existant |
| Conversion | BC accepted → nouvelle facture en un clic |

