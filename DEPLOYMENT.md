# NexusFlow — Procédure de déploiement et exploitation

## 1. Checklist pré-déploiement

- [ ] Toutes les modifications sont testées localement (preview Lovable)
- [ ] Aucun `console.error` ou warning critique dans la console du navigateur
- [ ] Les pages publiques s'affichent correctement (Landing, Pricing, About, Contact, Status)
- [ ] L'authentification (inscription, connexion, mot de passe oublié) fonctionne
- [ ] Les données existantes ne sont pas impactées (vérifier les migrations)
- [ ] Les policies RLS sont en place pour toute nouvelle table
- [ ] Le sitemap.xml est à jour si de nouvelles pages publiques ont été ajoutées
- [ ] Les meta tags (titre, description) sont présents sur les nouvelles pages

## 2. Déploiement

NexusFlow est déployé via **Lovable** :

1. Valider les changements dans le chat Lovable
2. Cliquer sur **Publish** dans l'interface Lovable
3. Vérifier le déploiement sur l'URL de production
4. Tester un parcours critique post-déploiement (login → dashboard → clients)

## 3. Rollback

En cas de bug critique après mise en production :

1. Ouvrir l'onglet **History** dans Lovable
2. Identifier la version stable précédente
3. Cliquer sur **Restore** pour revenir à cette version
4. Vérifier que le rollback est effectif sur l'URL de production
5. Documenter l'incident (cause, impact, résolution)

> Les backups de la base de données sont gérés automatiquement par Lovable Cloud.

## 4. Mode maintenance

Pour activer le mode maintenance (bandeau visible par tous les utilisateurs) :

1. Mettre à jour la valeur dans la base de données :
   - Table : `app_settings`
   - Clé : `maintenance_mode`
   - Valeur : `true` (activer) ou `false` (désactiver)
2. Le bandeau jaune s'affiche automatiquement sur toutes les pages

## 5. Monitoring post-déploiement

- Consulter la page **/status** pour vérifier l'état des services
- Surveiller les erreurs dans la console du navigateur
- Vérifier les logs des fonctions backend dans Lovable Cloud

## 6. Support et escalation

| Canal | Usage | Temps de réponse cible |
|-------|-------|------------------------|
| Formulaire /contact | Demandes générales, bugs | < 4 h (jours ouvrables) |
| Email support | Incidents critiques | < 2 h (jours ouvrables) |

### Flux de traitement des bugs

1. Le bug est remonté via le formulaire de contact (table `contact_messages`)
2. L'administrateur consulte les messages dans le panneau admin
3. Le bug est reproduit en preview Lovable
4. Correction et déploiement via la procédure standard
5. Confirmation au rapporteur par email

## 7. Archivage

- **Code** : versionné automatiquement par Lovable (historique complet)
- **Base de données** : backups automatiques via Lovable Cloud
- Avant toute mise à jour majeure, documenter la version courante dans ce fichier :

### Historique des versions

| Date | Version | Notes |
|------|---------|-------|
| 2026-03-11 | v1.0 | Lancement initial — toutes les fonctionnalités core |
