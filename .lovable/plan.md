

# Refonte du module Bon de Commande — Sémantique achat

## Problème actuel
Le module traite le bon de commande comme une facture envoyée à un client. En réalité, un bon de commande est un document d'**achat** : l'utilisateur (acheteur) l'envoie à un **fournisseur** pour commander des biens/services. C'est l'utilisateur qui paiera une fois le BC confirmé par le fournisseur.

## Ce qui change

### Sémantique
- "Client" → "Fournisseur" dans tout le module BC
- Le PDF affiche l'émetteur (vous) et le destinataire (fournisseur), sans IBAN, sans communication structurée, sans QR code de paiement, sans conditions de retard
- Les statuts deviennent : `draft` → `sent` → `confirmed` → `received` (ou `cancelled`)
- Suppression de la conversion BC → Facture (un BC n'est pas une facture de vente)

### Database
Nouvelle table `suppliers` pour stocker les fournisseurs séparément des clients :
```sql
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
-- RLS owner-based
-- Modifier purchase_orders : remplacer client_id par supplier_id (FK vers suppliers)
```

Migration pour adapter `purchase_orders` :
```sql
ALTER TABLE public.purchase_orders ADD COLUMN supplier_id uuid;
ALTER TABLE public.purchase_orders DROP COLUMN client_id;
-- + FK vers suppliers
```

### Fichiers à créer

1. **`src/hooks/useSuppliers.ts`** — Hook CRUD pour les fournisseurs
2. **`src/components/SupplierDialog.tsx`** — Dialog de création/édition fournisseur (inline dans le dialog BC ou séparé)

### Fichiers à modifier

3. **`src/components/PurchaseOrderDialog.tsx`**
   - Sélecteur "Fournisseur" au lieu de "Client"
   - Option de créer un fournisseur à la volée
   - Label "Date de livraison souhaitée" au lieu de "Date de validité"

4. **`src/hooks/usePurchaseOrders.ts`**
   - Requête avec `suppliers(company_name)` au lieu de `clients(company_name)`
   - `supplier_id` au lieu de `client_id`

5. **`src/lib/generatePurchaseOrderPdf.ts`**
   - Ne plus réutiliser le template facture tel quel
   - Créer une fonction PDF dédiée sans section paiement (pas d'IBAN, pas de QR, pas de communication structurée, pas de pénalités de retard)
   - En-tête : émetteur (votre société) + destinataire (fournisseur)
   - Métadonnées : date d'émission, date de livraison souhaitée, n° BC
   - Tableau des lignes, totaux, notes
   - Mention "Ce bon de commande ne constitue pas une facture"

6. **`src/pages/Invoices.tsx`** (onglet Bons de commande)
   - Colonne "Fournisseur" au lieu de "Client"
   - Statuts : `draft`, `sent`, `confirmed`, `received`, `cancelled`
   - Supprimer le bouton "Convertir en facture"
   - Labels FR mis à jour

### Statuts du BC

| Statut | Label FR | Signification |
|--------|----------|---------------|
| draft | Brouillon | En préparation |
| sent | Envoyé | Envoyé au fournisseur |
| confirmed | Confirmé | Fournisseur a accepté |
| received | Reçu | Marchandise/service reçu |
| cancelled | Annulé | BC annulé |

### PDF — Sections supprimées vs facture
- Pas de section "CONDITIONS DE PAIEMENT"
- Pas de section "PÉNALITÉS DE RETARD"
- Pas de section "COMMUNICATION STRUCTURÉE" / IBAN / BIC / QR code
- Pas de "FACTURER À" → remplacé par "FOURNISSEUR"
- Footer : "Bon de commande — Ce document ne constitue pas une facture"

