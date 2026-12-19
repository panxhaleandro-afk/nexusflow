# Feuille de route

- [ ] Suivi des paiements reçus par client, solde restant et alerte d’acompte dû (`client_payments`, onglets Paiements, alerte dashboard/fiche client) — tests et vérification connectée à exécuter.

- [x] Alerte dashboard des factures réellement envoyées dans Odoo et historique des cinquante derniers échanges ; 25 tests réussis, parcours connecté avec transmissions fictives vérifié sur ordinateur/mobile. Détection réelle en production en attente d’une connexion Odoo configurée.
- [x] Optional Odoo draft handoff: saved opt-in, monthly transfer of pending drafts from every month, local Peppol protection; 25 tests and connected settings/invoice checks passed. Live Odoo creation awaits a configured connection.

- [x] Alerte dashboard des factures brouillon avec accès aux brouillons de tous les mois ; sept tests réussis, anciens brouillons et parcours connecté vérifiés sur ordinateur/mobile.

- [x] Génération mensuelle fiable : montants relus, heures validées seulement, acomptes déduits, sans doublon (testée sur un compte d’essai).
- [ ] Transfert Odoo et envoi du PDF officiel au cabinet — en attente de la connexion Odoo dans Réglages.

- [x] Corriger la synchronisation des prestations vers leurs factures brouillon ; six tests réussis et parcours connecté vérifié sur un compte temporaire, données d’essai supprimées.

- [x] Mettre à jour Pro (8 €/mois, 35 clients, 8 €/utilisateur supplémentaire) et Entreprise (744 €/an payé en une fois).
- [x] Agrandir les pastilles de statut des tâches et renforcer leurs couleurs selon la capture.
- [x] Tester les règles tarifaires, le plafond réel de 35 clients et les statuts sur ordinateur/mobile avec un compte d’essai ; données d’essai supprimées.

- [x] Liaison directe entre fiches et choix explicite d’une société de facturation.
- [x] Regrouper prestations, frais et forfaits sur la société désignée (manuel et mensuel), conserver les sous-dossiers.
- [x] Vérifier les règles, le parcours connecté et la facture PDF ; données d’essai supprimées, fiches réelles inchangées.

- [x] Import AdminPulse : lecture XLSX/CSV, choix feuille/en-tête et correspondance des colonnes.
- [x] Import clients, prestations et notes historiques avec aperçu, dédoublonnage et rapport.
- [x] Tester les règles et le parcours connecté avec des fichiers d’essai (données d’essai supprimées).
- [ ] Vérifier le format réel AdminPulse — en attente d’un export utilisateur.
- [x] Adapter les correspondances à la capture AdminPulse, accepter les champs facultatifs incomplets et tester l’import.
- [x] Retirer les communications du mapping et résoudre automatiquement les références fiscales belges.
- [x] Investigate duplicate PEPPOL labels from source and tests; Graphify connection declined, no application changes applied.