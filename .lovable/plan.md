# Clôture mensuelle, équipe du cabinet, VA et QR codes

## 1. Équipe du cabinet : l'associé voit tout
- Un « cabinet » regroupe l'associé (admin) et ses collaborateurs. L'associé invite un collaborateur par e-mail depuis l'Administration.
- L'associé voit les clients, heures, frais et factures de tous les membres. Un collaborateur voit les clients du cabinet et ses propres heures, mais pas les coûts ni les marges.
- Les données existantes de chaque compte sont rattachées automatiquement à son cabinet.

## 2. Validation des heures par l'admin
- Nouvel écran « À valider » : les heures soumises par tous les membres, filtrables par collaborateur, client et mois, avec « Valider » ou « Renvoyer » ligne par ligne ou en lot.
- Seuls l'admin et l'associé peuvent valider. Un collaborateur soumet ses heures.

## 3. Écran de clôture mensuelle
- Choix du mois. Pour chaque client : heures validées (et leur valeur), heures encore non validées (signalées), frais refacturables, forfaits du mois, acomptes facturés et déjà déduits, factures envoyées, puis **solde à facturer**.
- Totaux du cabinet en haut. Un bouton « Préparer la facture » par client ouvre la facture déjà remplie.
- Bouton « Clôturer le mois » : enregistre un instantané des chiffres, et une alerte apparaît ensuite si une heure de ce mois est modifiée.
- Export PDF du récapitulatif.

## 4. Coordonnées SPF lues dans l'accusé de réception
- Le compte du SPF, le BIC et la communication structurée sont lus directement dans l'accusé de réception (PDF ou XML). Le réglage par défaut ne sert plus qu'en secours.
- La communication lue est gardée sur la fiche client pour la fois suivante.

## 5. Versements anticipés (VA)
- Le même import, mais pour les avis de versements anticipés : lecture du montant, du trimestre, de l'échéance, du compte VA du SPF et de la communication structurée propre aux VA.
- Si la communication n'est pas dans le document : champ à coller, avec un lien direct vers MyMinfin où l'administration la fournit. La lecture automatique dans MyMinfin n'est pas possible : il faut se connecter avec l'eID ou itsme.
- E-mail au client (FR/NL/EN) et historique VA sur la fiche client, comme pour la TVA.

## 6. QR code de paiement dans les e-mails TVA et VA
- Un QR code de paiement européen (montant, compte SPF, communication structurée) se scanne avec l'appli bancaire.
- L'e-mail est envoyé depuis NexusFlow, avec le QR code intégré et la déclaration en pièce jointe. Votre messagerie ne s'ouvre plus.
- Sans montant à payer (déclaration à zéro ou crédit), il n'y a pas de QR code.

## Détails techniques
- Équipe : tables `firms` (owner_id) et `firm_members` (firm_id, user_id, role). Helpers SECURITY DEFINER `user_firm_ids()` et `is_firm_admin(firm_id)`. Ajout de `firm_id` sur clients, time_entries, expenses, invoices, deadlines, documents, vat_submissions et collaborator_cost_rates, avec remplissage à partir de created_by. Nouvelles policies : lecture par membres du cabinet, écriture par propriétaire ou admin du cabinet. L'invitation passe par une edge function (auth admin invite) et une ligne membre en attente.
- Validation : le trigger `guard_time_entry_approval` exige `is_firm_admin` (ou associé/manager). L'écran lit les entrées du cabinet avec `approval_status = 'submitted'`.
- Clôture : table `monthly_closings` (firm_id, period, snapshot jsonb, closed_by, closed_at). Calcul pur dans `src/lib/monthlyClosing.ts` (solde = validé + frais + forfaits − acomptes non déduits − déjà facturé), couvert par des tests Vitest.
- Parsing : `vatXml.ts` et l'invite Gemini extraient aussi l'IBAN, le BIC et l'OGM du SPF. Nouveau type de document `advance_payment` dans `parse-vat-pdf`. Table `advance_payment_submissions`, ou `vat_submissions.kind` ('vat' | 'va').
- QR EPC : chaîne EPC069-12 générée dans `src/lib/vat/epcQr.ts` (réutilisée par la facture), tests à l'appui. Envoi par l'infrastructure e-mail transactionnelle de Lovable Cloud (domaine d'envoi à configurer), avec QR en PNG inline et le fichier en pièce jointe.
- Le compte VA par défaut (BE61 6792 0040 0617, PCHQBEBB) est à vérifier avant usage. Il ne sert que lorsque l'avis ne le mentionne pas.
