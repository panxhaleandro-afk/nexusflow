# Plan : Facturation via l'API directe Odoo

## Objectif
NexusFlow prépare les lignes de facture (régie, forfaits, frais refacturés) puis les envoie à Odoo sous forme de factures brouillon. Odoo garde la numérotation officielle, l'envoi Peppol/PDF, le lettrage bancaire et la comptabilité. NexusFlow récupère ensuite le numéro et le statut de paiement.

```text
[NexusFlow]                                   [Odoo]
 Temps en régie  ┐
 Forfaits        ├─ Brouillon validé ──API──>  Facture brouillon
 Frais refact.   ┘                             Validation + numéro
 Statut "Facturé dans Odoo" <──synchro──────  Paiement / lettrage
```

## Étapes (ordre de construction)

1. **Réglages Odoo** (Réglages → Intégrations)
   - URL de l'instance, nom de la base, identifiant utilisateur, clé API (stockée côté serveur, jamais relisible).
   - Bouton « Tester la connexion ».
   - Correspondances : compte de vente par défaut (ex. 700000), codes TVA (21 %, 12 %, 6 %, 0 %, autoliquidation), journal de ventes.

2. **Forfaits contractuels par client**
   - Sur la fiche client : un ou plusieurs forfaits (libellé, montant HT, TVA, périodicité mensuelle / trimestrielle / annuelle, date de début/fin).
   - Ajoutés automatiquement à la préparation de facture de la période.

3. **Liaison des clients avec Odoo**
   - Recherche du partenaire Odoo par numéro BCE/TVA ; création s'il n'existe pas.
   - Identifiant Odoo mémorisé sur le client ; badge « Lié à Odoo ».

4. **Préparation de facturation (lot de période)**
   - Écran « Préparation facturation » : par client, lignes régie + forfaits + frais, avec regroupement par catégorie (option existante réutilisée).
   - Statuts du lot : à préparer → validé → envoyé à Odoo → facturé → payé.
   - La génération mensuelle automatique du 1er du mois produit ces lots au lieu de factures NexusFlow définitives.

5. **Envoi vers Odoo**
   - Bouton « Envoyer vers Odoo » (par client ou en lot).
   - Création d'une facture brouillon Odoo avec lignes, comptes, codes TVA et pièces justificatives des frais en pièces jointes.
   - Anti-doublon : un lot déjà envoyé ne peut pas l'être à nouveau ; journal de chaque envoi (succès / erreur Odoo lisible).

6. **Synchronisation retour depuis Odoo**
   - Tâche planifiée (toutes les heures) qui lit l'état des factures envoyées : numéro officiel, statut validé, payé, annulé.
   - Prestations et frais verrouillés une fois la facture validée dans Odoo ; affichage « Facturé dans Odoo : FACT/2026/00142 (Payé) ».
   - Annulation dans Odoo → lignes libérées pour refacturation.

7. **Rôle de la facturation interne NexusFlow**
   - Les factures NexusFlow actuelles deviennent des documents de préparation ; numérotation, envoi Peppol et relances de paiement passent par Odoo lorsque l'intégration est active (option pour revenir au mode interne).

8. **Tests**
   - Calcul des forfaits par période, regroupement des lignes, correspondance TVA, anti-doublon, verrouillage après synchro.

## Coût
- NexusFlow : aucun surcoût.
- Odoo : API gratuite, mais nécessite un abonnement payant (Standard ou Custom) ; l'offre « une application gratuite » ne suffit pas.

## Détails techniques
- Appels Odoo via JSON-RPC (`/jsonrpc`, `execute_kw`) depuis des fonctions backend : `odoo-test-connection`, `odoo-sync-partner`, `odoo-push-invoice`, `odoo-pull-status` (cron horaire, auth cron).
- Modèles Odoo : `res.partner` (recherche `vat`), `account.move` (`move_type='out_invoice'`, `state='draft'`), `account.move.line`, `account.tax`, `account.account`, `ir.attachment`.
- Nouvelles tables : `odoo_settings` (par utilisateur, clé API chiffrée/write-only), `client_flat_fees`, `billing_batches` + `billing_batch_lines`, `odoo_sync_log`. Colonne `odoo_partner_id` sur `clients`, `odoo_move_id`/`odoo_name`/`odoo_payment_state` sur les lots.
- RLS par propriétaire sur toutes les nouvelles tables ; validation des entrées ; URL Odoo limitée au HTTPS.

## Optionnel
- Webhook Odoo (action automatisée) pour une synchro instantanée au lieu de l'horaire.
- Import du plan comptable et des taxes Odoo pour remplir les correspondances automatiquement.
