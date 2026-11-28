# Feuille de route NexusFlow — reprise des tâches de l'audit

Facturation Odoo et forfaits : déjà faits, repris plus tard. Ce plan reprend les autres actions de l'audit, dans l'ordre proposé.

## Étape 1 — Lecture des déclarations TVA (PDF / XML) → e-mail au client (priorité)
- Zone « glisser-déposer » sur la page Échéances et dans l'envoi d'e-mail : on dépose l’accusé Intervat (PDF), le XML Intervat ou le XML du logiciel comptable.
- Le fichier est lu automatiquement : client reconnu par son numéro de TVA, période, montants des cases 71 (à payer) et 72 (à récupérer).
- Écran de contrôle : vous vérifiez ou corrigez les montants avant envoi.
- E-mail prêt à envoyer dans la langue du client (FR/NL/EN), avec montant, date limite de paiement (le 20 du mois suivant), compte du SPF Finances et communication structurée.
- Cas particuliers : déclaration à zéro → e-mail rassurant sans paiement ; crédit (case 72) → e-mail expliquant restitution ou report.
- Le fichier est rangé dans les documents du client et la tâche TVA est marquée faite ; historique des envois par client.

## Étape 2 — Coordonnées de paiement SPF Finances
- Dans Réglages : compte bancaire du SPF Finances pour la TVA (pré-rempli, modifiable).
- Calcul de la communication structurée TVA du client, ou reprise de celle du document quand elle y figure.

## Étape 3 — Rôles d'équipe plus fins
- Aujourd'hui : seulement « admin » et « utilisateur ».
- Ajout : associé / manager / collaborateur. Un collaborateur ne voit ni les coûts horaires ni les marges.

## Étape 4 — Coûts horaires et rentabilité
- Coût horaire par collaborateur, daté (un changement ne modifie pas le passé).
- Tableau de bord : en-cours non facturé, rentabilité par client, taux de réalisation.
- Alerte quand un client au forfait dépasse 80 % du temps prévu.

## Étape 5 — Validation des temps et acomptes
- Circuit brouillon → soumis → validé : seules les heures validées par un associé ou un manager peuvent être facturées (manuellement et par la facturation mensuelle).
- Factures d'acompte déduites de la facture finale ; note de crédit si l'acompte dépasse le total.

## Détails techniques
- Étape 1 : étendre `supabase/functions/parse-vat-pdf` avec un parseur XML natif (sans entités externes, protection XXE) ; Gemini reste le secours pour les PDF scannés. Nouvelle table `vat_submissions` (client_id, period, case_71, case_72, ogm, source_document_id, email_sent_at) avec RLS propriétaire + grants. Composant de dépôt partagé Deadlines/EmailComposer ; envoi via le hub e-mail existant.
- Étape 2 : colonnes `spf_vat_iban`/`spf_vat_bic` sur `company_profiles` ; fonction OGM modulo 97 dans `src/lib` avec tests Vitest (cas de l'utilisateur).
- Étape 3 : étendre l'enum `app_role` (partner, manager, collaborator) ; fonction `has_role` existante ; RLS sur les colonnes de coûts.
- Étape 4 : table `collaborator_cost_rates` (user_id, rate, valid_from, valid_to) ; calculs en vue SQL, tests sur les formules.
- Étape 5 : `time_entries.approval_status` ; `invoice_lines.is_advance_deduction`, `advance_origin_id`.
