# Frais refacturés sur les factures de prestations

## Ce que vous pourrez faire
1. **Dépenses** : en saisissant une dépense liée à un client, cocher « À refacturer au client » (optionnel : majoration en %).
2. **Création de facture** (depuis les prestations) : après les saisies de temps du client, une section « Frais à refacturer » liste ses dépenses non encore refacturées, avec une case à cocher par frais.
3. Les frais cochés deviennent des lignes « Frais refacturés — description (date) » sur la facture (montant HT + TVA d'origine), inclus dans les totaux et l'aperçu. Avec le regroupement par catégorie actif, ils sont fusionnés en une seule ligne « Frais refacturés ».
4. Une fois la facture créée, les frais passent en « Refacturé » et ne sont plus proposés. Si la facture brouillon est supprimée, ils redeviennent disponibles.
5. Le relevé PDF de prestations affiche aussi une section « Frais refacturés » quand il y en a.

## Détails techniques
- Migration : `expenses` + `rebillable boolean default false`, `markup_percent numeric default 0`, `invoiced boolean default false`, `invoice_id uuid null` (FK invoices, on delete set null → re-disponible). `invoice_lines` + `expense_id uuid null` (FK expenses, on delete set null).
- `useExpenses` : types + `useUpdateExpense`; ExpensesTab : checkbox + champ majoration.
- Invoices.tsx : state `selectedExpenseIds`, lignes générées (unit_price = montant HT × (1+majoration), vat_rate calculé depuis vat_amount/amount, défaut 21 %), inclusion dans subtotal/TVA/total; bouton créer actif si temps OU frais sélectionnés.
- `useCreateInvoice` : accepte `expense_ids`, marque les dépenses `invoiced=true, invoice_id`.
- `generateTimesheetPdf` : paramètre optionnel `expenses`.
