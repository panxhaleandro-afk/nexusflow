# Facturation mensuelle et envoi du PDF officiel

## État vérifié
- La génération mensuelle est déjà active : le 1er du mois à 05 h UTC, pour le mois précédent.
- Elle crée des brouillons à partir des prestations validées, frais refacturables et forfaits dus. Elle ne produit ni n’envoie de PDF automatiquement.
- Aucun compte Odoo n’est configuré dans l’application. Aucun domaine d’envoi n’est associé au projet.
- Odoo reste la source des factures officielles, numéros et paiements ; les PDF de brouillons NexusFlow ne seront pas envoyés comme factures officielles.

## Résultat à réaliser
1. **Réglage par cabinet** : activer explicitement l’automatisation, choisir préparation seule ou émission et envoi via Odoo. Choisir les destinataires selon votre réponse. L’automatisation d’envoi reste désactivée tant que les réglages requis manquent.
2. **Montants à jour** : relire les durées, tarifs et descriptions enregistrés lors de la génération ; seules les heures validées sont incluses. Calculer les montants avant arrondi final, sans arrondir prématurément les heures. Inclure les frais, forfaits et acomptes applicables, conserver les sources et la société de facturation désignée.
3. **Génération fiable** : réserver les prestations et créer les lignes et totaux ensemble ; une relance ne peut ni facturer deux fois une prestation ni laisser un brouillon incomplet. Les heures validées tardivement restent accessibles au rattrapage, sans modifier une facture déjà émise.
4. **Circuit Odoo** : transférer les brouillons, contrôler le total retourné par Odoo et bloquer l’émission en cas d’écart. Selon le mode choisi, laisser le brouillon à valider ou émettre puis demander à Odoo l’envoi de son PDF officiel. Les erreurs de taxe, coordonnées ou connexion empêchent l’envoi plutôt que produire une facture approximative.
5. **Suivi dans Factures** : afficher séparément préparation, transfert, émission et demande d’envoi ; proposer une reprise sans doublon. Ne pas confondre une demande d’envoi avec une livraison confirmée.

## Conditions d’activation
- Renseigner et tester votre connexion Odoo dans les réglages, sans exposer la clé secrète.
- Vérifier la version Odoo, les taxes, le journal, le modèle PDF et les droits d’émission et d’envoi disponibles.
- Configurer l’expéditeur dans Odoo et vérifier les e-mails des destinataires.
- Aucun service d’e-mail supplémentaire dans NexusFlow n’est nécessaire si Odoo réalise l’envoi. Une alternative NexusFlow nécessiterait un domaine d’envoi et utiliserait un lien de téléchargement, les pièces jointes n’étant pas prises en charge par son service d’e-mails intégré.
- Confirmer les destinataires : client, cabinet ou les deux.

## Vérifications
- Tests : modifications de durée, tarif et description ; prestations non validées exclues ; frais seuls ; forfaits ; acomptes ; société de facturation ; arrondis ; relance sans doublon ; échec et reprise.
- Parcours connecté avec un compte d’essai : modifier une prestation, générer le mois, contrôler lignes et totaux dans Factures.
- Dans un environnement Odoo d’essai : contrôler le PDF officiel et envoyer uniquement à une adresse d’essai autorisée. Aucun envoi à un client réel pendant les tests.
- Conserver la cadence mensuelle existante ; pas de contrôle permanent supplémentaire. L’envoi mensuel attend la génération du 1er, les erreurs restent signalées pour reprise.

## Détails techniques
- Garder les règles de calcul communes dans `supabase/functions/_shared/` et les tester avec Vitest.
- Rendre la création et le marquage des sources transactionnels, avec contrôles d’accès et protection contre les exécutions concurrentes.
- Partager le transfert Odoo dans `_shared/`, sans import entre dossiers de fonctions.
- Traiter l’émission et l’envoi par facture avec identifiants de reprise stables ; vérifier l’état Odoo avant toute relance après un résultat incertain.
- Réutiliser le calendrier mensuel existant ; vérifier son authentification gérée avant toute modification de sa programmation.