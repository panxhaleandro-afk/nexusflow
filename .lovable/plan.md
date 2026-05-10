## Modifier le numéro d'une facture

Permettre la modification manuelle du numéro de facture, uniquement pour les factures en brouillon (les factures envoyées/payées restent verrouillées comme aujourd'hui — légalement requis).

### UI

Sur `src/pages/Invoices.tsx`, dans la cellule « N° » du tableau des factures :
- Pour les factures **draft** : ajouter un petit bouton crayon discret à droite du numéro.
- Pour les factures **sent / paid / cancelled** : aucun changement (icône cadenas conservée, pas d'édition).

Au clic sur le crayon, ouvrir une petite boîte de dialogue avec :
- Un champ texte pré-rempli avec le numéro actuel.
- Un message d'aide rappelant le format conseillé (`AAAA-NNN`).
- Boutons « Annuler » / « Enregistrer ».

### Logique

- Sauvegarde via `useUpdateInvoice` (déjà existant) → `update({ invoice_number })`.
- Validation côté client : champ non vide, trim des espaces.
- Si la base renvoie une erreur d'unicité (code `23505` sur `invoice_number`), afficher un toast clair : « Ce numéro est déjà utilisé ». La contrainte unique existante en base reste la garantie finale.
- En cas de succès : toast + invalidation de la query `invoices` (déjà gérée par le hook).
- Trace dans `audit_log` (action `update_invoice_number`, ancien et nouveau numéro) pour tracer la modification.

### Hors périmètre

- Pas de renumérotation automatique en série.
- Pas de modification du compteur `next_invoice_number` (la prochaine facture créée continuera la séquence depuis le max existant).
- Pas d'édition pour les factures verrouillées (sent / paid).