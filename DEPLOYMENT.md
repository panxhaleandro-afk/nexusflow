# NexusFlow — Procédures de déploiement et d'exploitation

> Document maître des procédures opérationnelles. Toute modification structurelle (nouveau module, edge function, table, cron) doit être reflétée ici.

## 0. Deployment Checklist (vue synthétique)

Checklist consolidée à dérouler **dans l'ordre** avant tout déploiement. Les sections suivantes (1–11) détaillent chaque module.

### 0.1 Prérequis

- [ ] Accès admin au projet Lovable (`a2fec85e-63f3-42f2-9ea3-d546d24a983a`)
- [ ] Compte full-access actif (`lpanxha@gmail.com`) pour smoke-tests Pro/Enterprise
- [ ] Lovable Cloud en état `ACTIVE_HEALTHY` (vérifier via `cloud_status`)
- [ ] Branche/version code à jour, aucune édition non sauvegardée en preview
- [ ] Backup récent disponible (Lovable Cloud auto + export manuel mensuel des tables critiques)
- [ ] Mode maintenance prêt à activer si déploiement à risque (`/admin` → toggle)
- [ ] Communication utilisateurs préparée si downtime > 5 min

### 0.2 Variables d'environnement & secrets requis

#### Frontend (`.env`, auto-géré — ne pas éditer)
| Variable | Usage |
|----------|-------|
| `VITE_SUPABASE_URL` | URL projet Supabase |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Anon key (publique) |
| `VITE_SUPABASE_PROJECT_ID` | Identifiant projet |

#### Edge functions / serveur (Supabase secrets)
| Secret | Source | Critique |
|--------|--------|----------|
| `SUPABASE_URL` | Auto | ✅ |
| `SUPABASE_ANON_KEY` | Auto | ✅ |
| `SUPABASE_SERVICE_ROLE_KEY` | Auto | ✅ (admin ops) |
| `SUPABASE_DB_URL` | Auto | ✅ (cron jobs) |
| `SUPABASE_PUBLISHABLE_KEY` | Auto | ✅ |
| `LOVABLE_API_KEY` | Auto (AI Gateway) | ✅ (AI features) |
| `FIRECRAWL_API_KEY` | Connector | ✅ (BCE/KBO lookup) |

- [ ] Tous les secrets ci-dessus présents (`secrets--fetch_secrets`)
- [ ] Aucun secret hardcodé en clair dans le code
- [ ] Quotas Lovable AI Gateway et Firecrawl non saturés

### 0.3 Ordre d'exécution des migrations

Toujours respecter cet ordre pour éviter les conflits de dépendances :

```text
1. Extensions       → pg_cron, pg_net (si nouveau cron)
2. Types & enums    → CREATE TYPE app_role, deadline_status, etc.
3. Tables           → CREATE TABLE (parents avant enfants)
4. Indexes          → CREATE INDEX
5. Functions        → has_role(), next_*_number(), update_updated_at_column()
6. Triggers         → handle_new_user, prevent_delete_sent_invoices
7. RLS              → ALTER TABLE ... ENABLE RLS + CREATE POLICY
8. Seed data        → INSERT obligation_types système, app_settings
9. Cron jobs        → cron.schedule() (via insert tool, pas migration)
```

- [ ] Migrations testées sur un compte sandbox avant prod
- [ ] Aucune modif des schémas réservés (`auth`, `storage`, `realtime`, `vault`)
- [ ] Toutes les nouvelles tables ont RLS activée + policies `auth.uid() = created_by`
- [ ] Rôles stockés dans `user_roles` (jamais sur `profiles` — privilege escalation)
- [ ] Validations temporelles via triggers, pas de `CHECK` non-immutable
- [ ] Cron jobs vérifiés actifs après migration : `SELECT * FROM cron.job;`

### 0.4 Étapes de déploiement

1. ✅ Cocher 0.1 → 0.3
2. Activer mode maintenance si nécessaire
3. Appliquer les migrations (ordre §0.3)
4. Vérifier `cloud_status = ACTIVE_HEALTHY`
5. Cliquer **Publish** dans Lovable (frontend)
6. Smoke-test post-déploiement (voir §2)
7. Désactiver mode maintenance
8. Surveiller logs edge functions 30 min après déploiement

### 0.5 Rollback — procédure rapide

En cas d'incident critique post-déploiement :

| Type de problème | Action immédiate |
|------------------|------------------|
| Bug UI / logique frontend | History → Restore version précédente |
| Edge function cassée | Redéployer version précédente du fichier `supabase/functions/<name>/index.ts` |
| Migration SQL fautive | **Migration inverse explicite** (un Restore code n'annule PAS le SQL) |
| Cron job en boucle d'erreur | `SELECT cron.unschedule('<jobname>');` puis investiguer |
| Données corrompues | Restaurer backup via support Lovable |
| Indisponibilité totale | Activer maintenance + ouvrir ticket support Lovable |

**Étapes détaillées** :

1. Activer le mode maintenance (`/admin` ou `UPDATE app_settings`)
2. Identifier la nature du problème (frontend / backend / DB / cron)
3. Appliquer l'action correspondante du tableau ci-dessus
4. Vérifier que les cron jobs sont toujours présents après rollback (`SELECT * FROM cron.job;`)
5. Tester le parcours qui était cassé
6. Désactiver mode maintenance
7. Documenter l'incident (cause, impact, durée, résolution) dans l'historique §11

```xml
<presentation-actions>
  <presentation-open-history>View History</presentation-open-history>
</presentation-actions>
```

> ⚠️ **Rappel critique** : un Restore via History rétablit le **code** mais **pas** le schéma de base de données. Toute migration appliquée reste en place — prévoir une migration inverse si nécessaire.

---



## 1. Checklist pré-déploiement

### Code & qualité
- [ ] Build sans erreur ni warning critique
- [ ] Tests `vitest` passent (`bunx vitest run`)
- [ ] Aucun `console.error` en preview Lovable sur les parcours critiques
- [ ] Lint TypeScript propre

### Base de données
- [ ] Toutes les nouvelles tables disposent de policies RLS (`auth.uid() = created_by` ou équivalent)
- [ ] Les rôles utilisent la table `user_roles` + fonction `has_role()` (jamais sur `profiles`)
- [ ] Les migrations ne touchent pas les schémas réservés (`auth`, `storage`, `realtime`, `vault`)
- [ ] Les cron jobs `pg_cron` sont toujours actifs après migration (vérifier `cron.job`)
- [ ] Les fonctions de numérotation (`next_invoice_number`, `next_credit_note_number`, `next_po_number`) testées sur un compte de test

### Edge functions
- [ ] Edge functions modifiées testées (logs sans erreur)
- [ ] Secrets requis présents (`LOVABLE_API_KEY`, `FIRECRAWL_API_KEY`, `SUPABASE_*`)
- [ ] `verify_jwt` correctement positionné dans `supabase/config.toml` si non-défaut

### Frontend & SEO
- [ ] Pages publiques s'affichent correctement (Landing, Pricing, About, Contact, Status, Cookies, Privacy, Terms)
- [ ] Authentification testée (signup, login, mot de passe oublié, MFA)
- [ ] Sitemap.xml à jour pour toute nouvelle page publique
- [ ] Meta tags (title <60c, description <160c) présents sur les nouvelles pages
- [ ] Cookie consent opt-in s'affiche pour un visiteur non identifié
- [ ] Acceptation TOS obligatoire à l'inscription

### Modules critiques à smoke-tester
- [ ] **Clients** : création + édition + AI auto-fill + lookup BCE/KBO
- [ ] **Deadlines** : création manuelle + génération automatique (TVA/IPP/ISOC/AGO) + sous-tâches
- [ ] **Time Tracking** : démarrage/arrêt timer + association à un mandat
- [ ] **Invoices** : création manuelle + numérotation YYYY-NNN + PDF + EPC QR + envoi (lock)
- [ ] **Credit Notes** : création depuis facture + numérotation CN-YYYY-NNN + PDF
- [ ] **Purchase Orders** : création + sélection fournisseur OU client comme fournisseur + PDF
- [ ] **Suppliers** : CRUD + import depuis client
- [ ] **Expenses** (Pro) : ajout dépense + upload justificatif
- [ ] **Compliance** : KYC, UBO, AML assessment, GDPR requests
- [ ] **Email** : composition + traduction AI + envoi transactionnel
- [ ] **Subscription** : sélection plan + trial Pro 14j + redirection wizard

## 2. Procédure de déploiement

NexusFlow est déployé via **Lovable Cloud**.

1. Vérifier l'état Cloud (`ACTIVE_HEALTHY`) avant publish
2. Valider les changements dans le chat Lovable
3. Cliquer sur **Publish** dans l'interface Lovable
4. Vérifier le déploiement sur l'URL de production
5. Smoke-test post-déploiement :
   - Login avec un compte de test
   - Création d'un client
   - Création d'une facture + génération PDF
   - Création d'un bon de commande + génération PDF
   - Vérification de la page `/status`

## 3. Rollback

En cas de bug critique après mise en production :

1. Ouvrir l'onglet **History** dans Lovable
2. Identifier la version stable précédente
3. Cliquer sur **Restore**
4. Vérifier que le rollback est effectif sur l'URL de production
5. Documenter l'incident (cause, impact, résolution)

> ⚠️ **Important** : Un Restore code n'annule **pas** les migrations SQL déjà appliquées. Si un rollback nécessite une réversion de schéma, créer une migration inverse explicite. Vérifier également que les cron jobs (`pg_cron`) sont toujours présents.

> Les backups de la base de données sont gérés automatiquement par Lovable Cloud.

## 4. Mode maintenance

Pour activer le bandeau de maintenance visible par tous les utilisateurs :

- **Méthode UI (recommandée)** : Page `/admin` → toggle "Mode maintenance"
- **Méthode SQL** : `UPDATE app_settings SET value = 'true' WHERE key = 'maintenance_mode';`

Le bandeau jaune (`MaintenanceBanner`) s'affiche automatiquement sur toutes les pages.

## 5. Monitoring post-déploiement

### Pages de monitoring
- **`/status`** — état des services (public)
- **`/admin`** — gestion utilisateurs, rôles, mode maintenance (admin uniquement)

### Edge functions critiques à surveiller
| Function | Usage | Trigger |
|----------|-------|---------|
| `invoice-reminders` | Relances factures (niveau 1 + mise en demeure) | Cron quotidien 07:00 |
| `compliance-reminders` | Alertes KYC/UBO/AML expirants | Cron quotidien |
| `ago-deadlines` | Génération AGO automatique | Cron annuel via `pg_cron` |
| `bce-lookup` | Extraction données BCE/KBO (Firecrawl) | Appel utilisateur |
| `extract-client-info` | AI auto-fill client | Appel utilisateur |
| `financial-advisor` | Conseil financier IA | Appel utilisateur |
| `translate-email` | Traduction emails IA | Appel utilisateur |
| `parse-vat-pdf` | Extraction PDF TVA | Appel utilisateur |

### Vérifications hebdomadaires
- [ ] Cron jobs `pg_cron` actifs (`SELECT * FROM cron.job;`)
- [ ] Logs des edge functions sans erreur récurrente
- [ ] Quotas Lovable AI Gateway et Firecrawl non saturés
- [ ] Pas de `gdpr_data_requests` en `pending` depuis > 25 jours

## 6. Procédure RGPD

Délai légal de réponse : **30 jours**.

### Traitement d'une `gdpr_data_request`
1. Identifier la demande dans `gdpr_data_requests` (status = `pending`)
2. Selon `request_type` :
   - **`access`** : exporter toutes les données du client (clients, deadlines, invoices, documents, kyc, ubo, aml, correspondence)
   - **`rectification`** : appliquer les corrections demandées
   - **`erasure`** : supprimer client + données associées (cascade) après vérification d'absence d'obligation légale de conservation
   - **`portability`** : export JSON/CSV transmissible
3. Mettre à jour `status = 'completed'`, renseigner `completion_date` et `notes`
4. Notifier le client par email (template `gdpr-completion`)

### Suppression d'un compte utilisateur
1. Vérifier l'absence de factures non clôturées (statut `sent`/`paid`)
2. Exporter les données pour archivage légal (factures = 7 ans)
3. Supprimer via Auth Admin (le `handle_new_user` trigger inverse via cascade RLS)

## 7. Backups & restauration

- **Backups automatiques** : Lovable Cloud (rétention selon plan)
- **Restauration** : passer par le support Lovable
- **Recommandation** : export manuel mensuel des tables critiques :
  - `clients`, `invoices`, `invoice_lines`, `credit_notes`, `purchase_orders`
  - `kyc_documents`, `ubo_records`, `aml_assessments`
  - `documents` (métadonnées) + bucket storage `client-documents`, `kyc-documents`

### Storage buckets
| Bucket | Public | Rétention recommandée |
|--------|--------|----------------------|
| `kyc-documents` | Non | 7 ans après fin de relation |
| `deadline-documents` | Non | 7 ans (obligation comptable BE) |
| `client-documents` | Non | 7 ans |
| `expense-documents` | Non | 7 ans |
| `company-logos` | Oui | Indéfini |

## 8. Comptes spéciaux

### Distinction des privilèges
- **Rôle `admin`** (table `user_roles`) → accès `/admin`, gestion utilisateurs, toggle maintenance
- **Full-access override** (`FULL_ACCESS_EMAILS` dans `src/hooks/useSubscription.ts`) → bypass des restrictions de plan (toujours `enterprise`)

Ces deux mécanismes sont **indépendants**. Un compte peut avoir l'un, l'autre, ou les deux.

### Comptes full-access actuels
- `lpanxha@gmail.com` (propriétaire)

### Procédure pour ajouter/retirer un compte full-access
1. Modifier la constante `FULL_ACCESS_EMAILS` dans `src/hooks/useSubscription.ts`
2. (Optionnel) Mettre à jour `subscriptions.plan = 'enterprise'` en base pour cohérence
3. Documenter le changement dans cette section

### Procédure pour promouvoir un admin
- Via UI : page `/admin` → changer le rôle de l'utilisateur
- Via SQL (premier admin uniquement) : `INSERT INTO user_roles (user_id, role) VALUES ('<uuid>', 'admin');`

## 9. Conformité légale belge

### Pages obligatoires (publiques)
- `/terms` — Conditions Générales
- `/privacy` — Politique de confidentialité (RGPD)
- `/cookies` — Politique cookies
- `/contact` — Coordonnées de contact

### Vérifications avant publication
- [ ] Cookie consent **opt-in** (jamais opt-out) via `CookieConsent` component
- [ ] Acceptation TOS obligatoire à l'inscription (case à cocher)
- [ ] Mentions légales présentes sur les factures (BCE, TVA, ITAA si applicable)
- [ ] Pénalités de retard conformes à la loi du 2 août 2002
- [ ] Footer avec lien vers `/privacy`, `/cookies`, `/terms`

### Conformité fiscale
- Numérotation séquentielle continue des factures (verrou `pg_advisory_xact_lock`)
- Impossible de supprimer une facture `sent` ou `paid` (trigger `prevent_delete_sent_invoices`)
- Conservation 7 ans des documents comptables

## 10. Support et escalation

| Canal | Usage | Temps de réponse cible |
|-------|-------|------------------------|
| Formulaire `/contact` | Demandes générales, bugs | < 4 h (jours ouvrables) |
| Email support | Incidents critiques | < 2 h (jours ouvrables) |

### Flux de traitement des bugs
1. Bug remonté via formulaire (`contact_messages`) ou email
2. Admin consulte les messages dans `/admin`
3. Reproduction en preview Lovable
4. Correction selon procédure standard (sections 1–2)
5. Confirmation au rapporteur par email

## 11. Archivage & gouvernance

- **Code** : versionné automatiquement par Lovable
- **Base de données** : backups automatiques + exports mensuels recommandés
- **Documentation** : ce fichier `DEPLOYMENT.md` est la source de vérité

### Historique des versions

| Date | Version | Notes |
|------|---------|-------|
| 2026-03-11 | v1.0 | Lancement initial — Clients, Deadlines, Invoices, Time Tracking |
| 2026-04-28 | v1.1 | Ajout : Purchase Orders (refonte achat), Suppliers, Credit Notes, MFA, Compliance étendue (AML/UBO/KYC/GDPR), Subscriptions Freemium/Pro/Enterprise, Email AI, Financial Advisor, Setup Wizard, edge functions cron (`invoice-reminders`, `compliance-reminders`, `ago-deadlines`), comptes full-access, mode maintenance UI |
