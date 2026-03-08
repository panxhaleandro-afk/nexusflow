

## Problem

The email composer code correctly defaults to French, but all 7 email templates stored in the database are written in Dutch (names, subjects, and bodies are all in Dutch/Flemish).

## Plan

### 1. Database migration — Update all 7 templates to French

Run a single SQL migration that updates each template's `name`, `subject_template`, `body_template`, and `language` fields from Dutch to French:

| Current (NL) | New (FR) | Category |
|---|---|---|
| Jaarrekening klaar | Comptes annuels prêts | annual_accounts |
| Vennootschapsbelasting ingediend | Impôt des sociétés déposé | corporate_tax |
| Ontbrekende documenten | Documents manquants | documents_request |
| Opdracht afgerond | Mission terminée | general |
| Personenbelasting ingediend | IPP déposée | income_tax |
| Betalingsherinnering | Rappel de paiement | payment_reminder |
| BTW-aangifte ingediend | Déclaration TVA déposée | vat_return |

All template bodies will be translated to professional French with Belgian accounting terminology (Intervat, Biztax, Tax-on-web, BNB, SPF Finances). The `language` column will be set to `'fr'` for all rows.

### Files changed
- **Database migration only** — no code changes needed (composer is already French)

