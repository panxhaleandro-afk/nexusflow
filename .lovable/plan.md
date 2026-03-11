

# Déploiement et exploitation — Plan d'implémentation

## Constat actuel

- **CI/CD** : Lovable gère le build/deploy automatiquement (pas de pipeline custom)
- **Rollback** : Lovable offre un système de versions intégré (revert via chat ou History tab)
- **Page de statut/maintenance** : inexistante
- **Support** : page Contact existe (`/contact`) avec formulaire vers `contact_messages`
- **Backup** : backups BDD automatiques via Lovable Cloud ; pas de procédure documentée côté code

## Ce qui sera implémenté

### 1. Page de statut / maintenance (`/status`)
Page publique affichant l'état des services (API, base de données, authentification) avec indicateurs visuels vert/orange/rouge. Inclut un mode maintenance activable via une variable (pour afficher un bandeau global quand l'app est en maintenance planifiée).

### 2. Bandeau de maintenance global
Composant `MaintenanceBanner` affiché en haut de toutes les pages quand le mode maintenance est actif (contrôlé par une table `app_settings` en base ou un flag simple).

### 3. Checklist de déploiement documentée
Fichier `DEPLOYMENT.md` à la racine avec :
- Checklist pré-déploiement (tests, validation, backup)
- Procédure de rollback (via Lovable History)
- Contacts support et escalation
- Procédure de maintenance planifiée

### 4. Lien "Statut" dans le footer et la navbar

## Fichiers impactés

| Fichier | Action |
|---------|--------|
| `src/pages/StatusPage.tsx` | Nouveau — page statut des services |
| `src/components/MaintenanceBanner.tsx` | Nouveau — bandeau maintenance |
| `DEPLOYMENT.md` | Nouveau — checklist déploiement |
| `src/App.tsx` | Ajout route `/status` + MaintenanceBanner |
| `src/components/PublicFooter.tsx` | Ajout lien Statut |
| `src/components/PublicNavbar.tsx` | Ajout lien Statut (optionnel, dans le menu) |

## Détails techniques

### Page StatusPage
- Appel health-check vers l'API backend (`supabase.from('profiles').select('count')`) pour vérifier la connectivité BDD
- Vérification auth via `supabase.auth.getSession()`
- Affichage de badges vert/rouge par service
- Section "Historique des incidents" (statique pour le moment, extensible)

### MaintenanceBanner
- Lecture d'un flag `maintenance_mode` depuis une table `app_settings` (clé/valeur)
- Si actif : bandeau jaune fixe en haut "Maintenance en cours — certaines fonctionnalités peuvent être indisponibles"
- Migration SQL pour créer la table `app_settings` avec une ligne `maintenance_mode = false`

### DEPLOYMENT.md
Checklist complète : validation pré-prod, procédure de publication via Lovable, rollback, monitoring post-déploiement, contacts support

