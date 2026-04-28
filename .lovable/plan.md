# Mise à jour des procédures (DEPLOYMENT.md)

## Constat

Le seul document de procédures est `DEPLOYMENT.md`. Il date de la v1.0 (mars 2026) et ne reflète plus l'état actuel du projet. De nombreux modules, edge functions et procédures opérationnelles ont été ajoutés depuis et n'y figurent pas.

## Écarts identifiés

### Modules absents de la checklist
- Purchase Orders (refonte récente — sémantique achat, fournisseurs)
- Suppliers (nouveau hook, possibilité d'utiliser clients comme fournisseurs)
- Credit Notes (CN-YYYY-NNN)
- Invoices (numérotation YYYY-NNN, lock send/paid, e-invoice UBL, Peppol)
- Compliance (AML, UBO, KYC, GDPR requests, Audit log)
- MFA (enroll + challenge)
- Subscriptions (Freemium / Pro / Enterprise, trials, comptes full-access)
- Email system (templates, AI translation, transactional)
- Financial Advisor & Dashboard insights
- Setup Wizard / Onboarding
- BCE/KBO lookup, Intervat export, Fiscal portals

### Edge functions et cron à monitorer (absents)
- `invoice-reminders` (cron quotidien 07:00)
- `compliance-reminders`
- `ago-deadlines` (génération AGO via pg_cron)
- `bce-lookup`, `extract-client-info`, `financial-advisor`, `translate-email`, `parse-vat-pdf`

### Procédures manquantes
- Backups DB : pas de procédure de restauration documentée
- RGPD : pas de procédure pour traiter les `gdpr_requests` (export/suppression dans le délai légal)
- Comptes full-access (override email dans `useSubscription`) — non documenté
- Gestion des secrets (LOVABLE_API_KEY, FIRECRAWL_API_KEY, SUPABASE_*)
- Storage buckets (kyc-documents, deadline-documents, client-documents, expense-documents, company-logos) — politique de rétention
- Procédure de pause/resume Lovable Cloud (états `INACTIVE`, `COMING_UP`)
- Conformité légale belge : TOS, cookie consent, mentions légales — vérifications avant publication
- Tests : `vitest` configuré mais non mentionné dans la checklist

### Incohérences mineures
- `README.md` contient encore le placeholder `REPLACE_WITH_PROJECT_ID` (à remplacer par l'ID Lovable réel) — optionnel
- L'historique des versions s'arrête à v1.0 (mars 2026) alors que beaucoup de travail a été fait depuis

## Plan d'action

### 1. Réécrire `DEPLOYMENT.md`

Sections mises à jour :

1. **Checklist pré-déploiement** — étendue pour couvrir :
   - Lint TypeScript / build sans erreur
   - Tests vitest verts
   - Toutes les nouvelles tables ont des policies RLS
   - Edge functions modifiées testées (logs sans erreur)
   - Cron jobs (`pg_cron`) toujours actifs après migration
   - Numérotations séquentielles (invoices, credit notes, PO) testées
   - Mentions légales / cookie consent affichés sur les pages publiques

2. **Déploiement** — ajout :
   - Vérification du statut Cloud (`ACTIVE_HEALTHY`) avant publish
   - Smoke-test d'un parcours achat (création BC) et facturation (facture + PDF)

3. **Rollback** — précisions :
   - Les migrations SQL ne sont pas annulées par un Restore code (prévoir migration inverse si nécessaire)
   - Vérifier que les cron jobs sont toujours présents après rollback

4. **Maintenance** — inchangé (déjà à jour, table `app_settings`)

5. **Monitoring** — étendu :
   - Liste des edge functions critiques à surveiller (logs)
   - Cron jobs à vérifier hebdomadairement (`invoice-reminders`, `compliance-reminders`, `ago-deadlines`)
   - Page `/status` + page `/admin` (toggle maintenance, gestion utilisateurs)

6. **Nouvelle section : Procédure RGPD**
   - Traitement des `gdpr_requests` (export, suppression) dans les 30 jours
   - Suppression d'un compte utilisateur (cascade clients/factures)
   - Export des données d'un utilisateur

7. **Nouvelle section : Backups & restauration**
   - Backups automatiques Lovable Cloud (fréquence, rétention)
   - Procédure de restauration via support Lovable
   - Recommandation export manuel mensuel des tables critiques (invoices, clients)

8. **Nouvelle section : Comptes spéciaux**
   - Liste des emails avec full-access (`FULL_ACCESS_EMAILS` dans `useSubscription.ts`)
   - Procédure pour ajouter/retirer un compte full-access
   - Distinction rôle `admin` (table `user_roles`) vs full-access (override plan)

9. **Nouvelle section : Conformité légale belge**
   - Pages obligatoires : `/terms`, `/privacy`, `/cookies`, `/contact`
   - Cookie consent opt-in (CookieConsent component)
   - Acceptation TOS obligatoire à l'inscription
   - Mention NexusFlow + numéro BCE sur factures

10. **Historique des versions** — ajout d'une entrée v1.1 (avril 2026) listant les modules ajoutés

### 2. Mettre à jour `README.md` (optionnel)

- Remplacer `REPLACE_WITH_PROJECT_ID` par l'ID réel du projet Lovable
- Ajouter une note pointant vers `DEPLOYMENT.md` pour les procédures opérationnelles

## Livrables

- `DEPLOYMENT.md` réécrit (≈ 200 lignes, structure ci-dessus)
- `README.md` corrigé (placeholder + lien vers DEPLOYMENT)

Aucun changement de code ni de base de données — uniquement de la documentation.
