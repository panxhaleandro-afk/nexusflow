

# Plan : Numérotation chronologique des factures + protection des factures envoyées

## Objectif
1. Numérotation séquentielle : `2026-001`, `2026-002`, etc. (basée sur la dernière facture en base)
2. Interdire la suppression des factures avec statut `sent` ou `paid`

## Modifications

### 1. Base de données — Fonction SQL pour le prochain numéro
Créer une fonction `next_invoice_number()` qui :
- Cherche le plus grand numéro pour l'année en cours parmi les factures de l'utilisateur
- Retourne `YYYY-NNN` incrémenté (ex: `2026-001`, `2026-002`)
- Format : année sur 4 chiffres, tiret, séquence sur 3 chiffres

```sql
CREATE OR REPLACE FUNCTION public.next_invoice_number(_user_id uuid)
RETURNS text ...
```

### 2. Hook `useInvoices.ts`
- Ajouter un hook `useNextInvoiceNumber()` qui appelle la fonction RPC
- Remplacer l'appel à `generateInvoiceNumber()` dans `useCreateInvoice`

### 3. `src/pages/Invoices.tsx`
- Remplacer `generateInvoiceNumber()` par l'appel RPC pour obtenir le prochain numéro séquentiel
- **Bouton supprimer** : masquer ou désactiver si `inv.status === 'sent'` ou `inv.status === 'paid'`
- Mettre à jour `handleDelete` pour vérifier le statut côté client

### 4. `src/components/ManualInvoiceDialog.tsx`
- Même remplacement de `generateInvoiceNumber()` par le prochain numéro séquentiel via RPC

### 5. Base de données — RLS/trigger (optionnel mais recommandé)
Ajouter un trigger `prevent_delete_sent_invoices` sur la table `invoices` qui bloque le DELETE si `status IN ('sent', 'paid')` — protection côté serveur.

## Aucune nouvelle table requise

