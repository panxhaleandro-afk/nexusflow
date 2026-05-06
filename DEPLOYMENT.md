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

## 6. Procédures RGPD & AML

NexusFlow traite des données personnelles (clients, contacts, UBO) et des données de conformité financière (KYC, AML, PEP). Cette section couvre les obligations RGPD (Règlement UE 2016/679) et anti-blanchiment (loi belge du 18 sept. 2017 transposant la 4e/5e directive AML).

> **Délai légal de réponse RGPD : 30 jours** (art. 12.3 RGPD).
> **Conservation AML : 10 ans** après fin de la relation d'affaires (art. 60 loi AML BE).
> **Conservation comptable : 7 ans** (Code des impôts BE).

### 6.1 Politique de rétention des données

| Catégorie | Tables / buckets | Durée | Base légale |
|-----------|------------------|-------|-------------|
| Données client actif | `clients`, `contact_persons` | Durée de la relation + 10 ans | AML art. 60 |
| Documents KYC | `kyc_documents`, bucket `kyc-documents` | 10 ans après fin relation | AML art. 60 |
| Évaluations AML | `aml_assessments`, `client_acceptance` | 10 ans | AML art. 60 |
| UBO | `ubo_records` | 10 ans | AML art. 74 |
| Factures & lignes | `invoices`, `invoice_lines`, `credit_notes` | 7 ans | Art. 315 CIR |
| Bons de commande | `purchase_orders`, `purchase_order_lines` | 7 ans | Art. 315 CIR |
| Documents comptables | `documents`, bucket `client-documents`, `expense-documents`, `deadline-documents` | 7 ans | Art. 315 CIR |
| Relances paiement | `invoice_reminders` | 7 ans | Preuve mise en demeure |
| Correspondance | `client_correspondence` | 5 ans | Preuve communication |
| Notes internes | `client_notes` | Suppression libre sur demande | Pas d'obligation légale |
| Logs d'audit | `audit_log` | 5 ans | Traçabilité interne |
| Demandes RGPD | `gdpr_data_requests` | 5 ans (preuve traitement) | RGPD art. 5.2 |
| Profils utilisateurs | `profiles`, `auth.users` | Jusqu'à demande de suppression | RGPD art. 17 |
| Messages contact | `contact_messages` | 1 an puis purge | Aucune (à purger) |

**Champs liés** : `client_compliance.retention_expiry_date` et `client_compliance.next_review_date` permettent de planifier les revues annuelles.

### 6.2 Traitement d'une demande RGPD (`gdpr_data_requests`)

**Workflow** : `pending` → `in_progress` → `completed` (ou `rejected` avec motif).

1. Identifier la demande : `SELECT * FROM gdpr_data_requests WHERE status = 'pending' ORDER BY request_date;`
2. Vérifier l'identité du demandeur (KYC à recroiser)
3. Selon `request_type` :

#### a) `access` — Droit d'accès (art. 15)
Exporter au format JSON toutes les données rattachées au `client_id` :
```sql
-- Exemple d'agrégat (à packager en script ou edge function dédiée)
SELECT
  (SELECT row_to_json(c) FROM clients c WHERE c.id = $1) AS client,
  (SELECT json_agg(cp) FROM contact_persons cp WHERE cp.client_id = $1) AS contacts,
  (SELECT json_agg(i) FROM invoices i WHERE i.client_id = $1) AS invoices,
  (SELECT json_agg(d) FROM deadlines d WHERE d.client_id = $1) AS deadlines,
  (SELECT json_agg(k) FROM kyc_documents k WHERE k.client_id = $1) AS kyc,
  (SELECT json_agg(u) FROM ubo_records u WHERE u.client_id = $1) AS ubo,
  (SELECT json_agg(a) FROM aml_assessments a WHERE a.client_id = $1) AS aml,
  (SELECT json_agg(cc) FROM client_correspondence cc WHERE cc.client_id = $1) AS correspondence;
```
- Joindre les fichiers des buckets (`kyc-documents`, `client-documents`)
- Transmettre via canal sécurisé (email chiffré ou lien temporaire)

#### b) `rectification` — Droit de rectification (art. 16)
- Appliquer les corrections aux champs concernés
- Tracer dans `audit_log` (action = `rectification`, details = champs modifiés)

#### c) `erasure` — Droit à l'effacement (art. 17)
⚠️ **Refus possible si obligation légale de conservation** (AML 10 ans, comptable 7 ans).
1. Vérifier qu'il n'existe pas d'obligation prévalente :
```sql
SELECT count(*) FROM invoices WHERE client_id = $1 AND issue_date > now() - interval '7 years';
SELECT count(*) FROM kyc_documents WHERE client_id = $1 AND upload_date > now() - interval '10 years';
```
2. Si conservation requise → réponse motivée, status = `rejected`, notes documentées
3. Sinon → suppression cascade :
```sql
-- Données supprimables (le reste est cascade RLS via created_by)
DELETE FROM client_notes WHERE client_id = $1;
DELETE FROM client_correspondence WHERE client_id = $1;
DELETE FROM contact_persons WHERE client_id = $1;
DELETE FROM clients WHERE id = $1; -- cascade sur tags, etc.
```
4. Purger les fichiers des buckets associés

#### d) `portability` — Droit à la portabilité (art. 20)
- Export structuré (JSON ou CSV) lisible par machine
- Limité aux données fournies par la personne (pas les analyses dérivées)

#### e) `objection` — Droit d'opposition (art. 21)
- Cesser le traitement à des fins prospectives
- Mettre `client_compliance.gdpr_consent = false`

4. **Clôture** :
```sql
UPDATE gdpr_data_requests
SET status = 'completed',
    completion_date = CURRENT_DATE,
    notes = 'Demande traitée — export envoyé à <email> le <date>'
WHERE id = $1;
```
5. Logger l'opération dans `audit_log` (voir §6.5)
6. Notifier le client par email (composer manuel via `EmailComposer` — aucun template `gdpr-completion` n'est seedé à ce jour)

### 6.3 Suppression d'un compte utilisateur (collaborateur)

1. Vérifier l'absence de factures `sent`/`paid` non transférées
2. Exporter les données pour archivage légal (7 ans)
3. Réassigner les éléments critiques à un autre utilisateur si besoin (UPDATE `created_by`)
4. Supprimer via Auth Admin → cascade RLS sur les tables `created_by`
5. Conserver `audit_log` (log non supprimable, retention 5 ans)

### 6.4 Procédures AML (anti-blanchiment)

#### Identification & vérification (CDD)
À effectuer **avant** d'entrer en relation d'affaires :
1. Créer le client → page `/clients/new`
2. Remplir `client_compliance.kyc_status` = `in_progress`
3. Uploader pièces d'identité dans `kyc_documents` (bucket `kyc-documents`)
4. Renseigner les UBO (`ubo_records`) avec `ownership_percentage` ≥ 25%
5. Réaliser une `aml_assessment` (PEP, pays à risque, structure complexe, cash intensif)
6. Décision d'acceptation dans `client_acceptance` (`accepted`/`rejected` + motif)
7. Marquer `kyc_status = 'verified'` + `kyc_verified_date`

#### Surveillance continue
- Revue annuelle : `client_compliance.next_review_date` ≤ aujourd'hui
- Edge function `compliance-reminders` (cron quotidien) génère les alertes
- Vérifier les changements UBO et le statut PEP au moins 1×/an

#### Risque élevé — Mesures renforcées (EDD)
Si `aml_assessments.overall_risk = 'high'` :
- Approbation senior obligatoire (note dans `client_acceptance.conditions`)
- Source des fonds documentée (`source_of_funds`)
- Surveillance accrue des transactions
- Revue tous les 6 mois (et non annuelle)

#### Déclaration de soupçon (CTIF/CFI)
Hors scope applicatif : à effectuer manuellement via le portail CTIF si soupçon avéré. Tracer dans `client_notes` (sans détail du contenu de la déclaration — interdit par la loi).

### 6.5 Audit logging

La table `audit_log` est **append-only** (RLS interdit UPDATE/DELETE).

**Champs** : `user_id`, `action`, `table_name`, `record_id`, `details` (jsonb), `created_at`.

**Actions à logger systématiquement** :
- `gdpr_request_processed` (avec request_type + client_id)
- `client_data_exported`
- `client_data_erased`
- `kyc_verified`, `kyc_rejected`
- `aml_assessment_high_risk`
- `subscription_plan_changed`
- `role_assigned`, `role_revoked`
- `mfa_enrolled`, `mfa_removed`
- `invoice_sent`, `invoice_voided`
- `maintenance_mode_toggled`

**Pattern d'insertion** (côté client via hook `useAuditedMutation` ou directement) :
```ts
await supabase.from('audit_log').insert({
  user_id: user.id,
  action: 'gdpr_request_processed',
  table_name: 'gdpr_data_requests',
  record_id: requestId,
  details: { request_type: 'erasure', client_id: clientId },
});
```

**Consultation** : page `/admin` (à exposer si pas déjà fait) ou requête directe :
```sql
SELECT created_at, action, table_name, details
FROM audit_log
WHERE user_id = $1
ORDER BY created_at DESC LIMIT 100;
```

### 6.6 Vérification de conformité après déploiement

Checklist à dérouler après tout déploiement touchant : `clients`, `kyc_documents`, `ubo_records`, `aml_assessments`, `client_compliance`, `gdpr_data_requests`, `audit_log`, ou les pages `/privacy`, `/cookies`, `/terms`.

#### RLS & accès
- [ ] `aml_assessments`, `kyc_documents`, `ubo_records`, `client_compliance`, `gdpr_data_requests` : RLS activée, policy `auth.uid() = created_by`
- [ ] `audit_log` : INSERT autorisé, UPDATE/DELETE bloqués (vérifier qu'aucune nouvelle policy n'a été ajoutée par erreur)
- [ ] `contact_messages` : SELECT réservé aux admins (`has_role(auth.uid(), 'admin')`)
- [ ] Buckets `kyc-documents`, `client-documents`, `expense-documents`, `deadline-documents` : non publics
- [ ] Lancer `security--run_security_scan` → 0 finding critique

#### Frontend & UX
- [ ] Bandeau cookie consent **opt-in** s'affiche au 1er visit (vérifier en navigation privée)
- [ ] Pages `/privacy`, `/cookies`, `/terms` accessibles et à jour (date de dernière révision visible)
- [ ] Case TOS **obligatoire** à l'inscription (signup bloqué sans coche)
- [ ] Lien "Mes droits RGPD" visible dans Settings → permet de soumettre une demande
- [ ] Onglet `ComplianceTab` du client affiche : KYC status, UBO, AML risk, dates de revue

#### Données & cron
- [ ] `compliance-reminders` cron actif : `SELECT * FROM cron.job WHERE jobname LIKE '%compliance%';`
- [ ] Aucune `gdpr_data_requests` `pending` depuis > 25 jours :
```sql
SELECT id, request_date, request_type, client_id
FROM gdpr_data_requests
WHERE status = 'pending'
  AND request_date < CURRENT_DATE - interval '25 days';
```
- [ ] Aucun client avec `kyc_status = 'in_progress'` depuis > 30 jours
- [ ] Aucun `aml_assessments` `overall_risk = 'high'` sans `client_acceptance.conditions` documentées
- [ ] `client_compliance.next_review_date` renseigné pour tous les clients actifs avec relation > 1 an

#### Audit log
- [ ] Insertion dans `audit_log` testée pour au moins une action sensible (ex : suppression client)
- [ ] Vérifier qu'aucune action critique récente n'est absente du log :
```sql
SELECT action, count(*) FROM audit_log
WHERE created_at > now() - interval '7 days'
GROUP BY action ORDER BY count DESC;
```

#### Conservation
- [ ] Job de purge `contact_messages > 1 an` exécuté ou planifié
- [ ] Aucun document supprimé prématurément (vérifier `kyc_documents` les plus anciens)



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

## 9. MFA & accès par abonnement (configuration + tests)

Cette section couvre la configuration et la validation de l'authentification multi-facteurs (MFA/TOTP) et du contrôle d'accès basé sur le plan d'abonnement, y compris l'override email full-access.

### 9.1 MFA (TOTP) — Configuration

NexusFlow utilise le MFA TOTP natif de Lovable Cloud (Auth → Factors).

**Configuration côté Cloud (une seule fois)**
1. Cloud → Users → Auth Settings → onglet **MFA**
2. Activer **TOTP factor** (Time-based One-Time Password)
3. Vérifier que le **Password HIBP Check** est activé (recommandé)
4. Sauvegarder

**Composants frontend impliqués**
- `src/components/MfaEnroll.tsx` — enrôlement (QR code + saisie code TOTP)
- `src/components/MfaChallenge.tsx` — challenge à la connexion
- `src/pages/SettingsPage.tsx` — section MFA accessible à l'utilisateur

### 9.2 MFA — Test pas-à-pas

**Test enrôlement (compte sans MFA)**
1. Se connecter avec un compte de test
2. Aller dans **Settings** → section **Sécurité / MFA**
3. Cliquer **Activer MFA** → un QR code s'affiche
4. Scanner avec une app TOTP (Google Authenticator, Authy, 1Password)
5. Saisir le code à 6 chiffres généré
6. Vérifier le toast "MFA activé"
7. ✅ Vérifier en base : `SELECT * FROM auth.mfa_factors WHERE user_id = '<uuid>';` retourne 1 ligne `verified`

**Test challenge (compte avec MFA)**
1. Se déconnecter
2. Reconnecter avec email/password
3. ✅ Vérifier que `MfaChallenge` s'affiche après le mot de passe
4. Saisir le code TOTP courant → connexion finalisée
5. ✅ Tenter avec un mauvais code → erreur affichée, pas de session créée

**Test désactivation**
1. Settings → MFA → **Désactiver**
2. Confirmer avec mot de passe
3. ✅ Reconnexion ne demande plus le code TOTP

### 9.3 Plans d'abonnement — Architecture

| Plan | Accès | Trial |
|------|-------|-------|
| `freemium` | Modules de base (Clients, Time, Invoices, Settings) | — |
| `pro` | + Deadlines, Compliance, Expenses, Financial Advisor | 14 jours auto |
| `enterprise` | Tout (réservé full-access overrides) | — |

**Sources de vérité**
- Table `subscriptions` (`plan`, `trial_ends_at`)
- Hook `src/hooks/useSubscription.ts` (calcul plan effectif + override)
- Composant `src/components/FeatureGate.tsx` (verrou par plan requis)
- Sidebar `src/components/AppSidebar.tsx` (icône Pro sur items verrouillés)

### 9.4 Configurer un changement de plan utilisateur

**Via UI (utilisateur final)**
1. `/select-plan` ou Settings → Billing
2. Sélectionner Pro → trial 14j démarre automatiquement (`trial_ends_at = now() + 14d`)
3. À l'expiration, retombe en `freemium` (calcul dans `useSubscription`)

**Via SQL (admin/support)**
```sql
-- Promouvoir en Pro avec trial
UPDATE public.subscriptions
SET plan = 'pro', trial_ends_at = now() + interval '14 days'
WHERE user_id = '<uuid>';

-- Promouvoir en Enterprise (illimité)
UPDATE public.subscriptions
SET plan = 'enterprise', trial_ends_at = NULL
WHERE user_id = '<uuid>';

-- Rétrograder
UPDATE public.subscriptions
SET plan = 'freemium', trial_ends_at = NULL
WHERE user_id = '<uuid>';
```

### 9.5 Full-access override par email — Configuration

Mécanisme indépendant de la table `subscriptions` qui force `plan = 'enterprise'` côté client pour des emails listés en dur.

**Localisation** : `src/hooks/useSubscription.ts`

```ts
const FULL_ACCESS_EMAILS = ["lpanxha@gmail.com"];
```

**Ajouter un compte full-access**
1. Éditer `FULL_ACCESS_EMAILS` (ajouter l'email en minuscules)
2. (Recommandé) Aligner la base : `UPDATE subscriptions SET plan = 'enterprise' WHERE user_id = (SELECT id FROM auth.users WHERE email = '<email>');`
3. Documenter dans §8 (Comptes spéciaux)
4. L'utilisateur doit se reconnecter (ou refresh) pour que l'override s'applique

**Retirer un compte full-access**
1. Retirer l'email de `FULL_ACCESS_EMAILS`
2. (Optionnel) Repasser le plan en base : `UPDATE subscriptions SET plan = 'freemium' WHERE user_id = ...`
3. L'utilisateur revient au plan réel de la table `subscriptions` au prochain refresh

> ⚠️ Ne **jamais** vérifier le full-access côté serveur (RLS) avec ce mécanisme — c'est un override UI uniquement. Pour un accès admin réel, utiliser le rôle `admin` (table `user_roles` + `has_role()`).

### 9.6 Tests de l'accès par plan

À exécuter avec **3 comptes de test** (un par plan) :

**Compte freemium**
- [ ] Sidebar : items `Deadlines`, `Compliance` affichent l'icône `ProBadge` et sont grisés
- [ ] Clic sur un item verrouillé → `UpgradeModal` s'ouvre
- [ ] `/deadlines` accédé via URL directe → `FeatureGate` affiche le mur "Fonctionnalité Pro"
- [ ] Bandeau "Plan Freemium" visible en bas de sidebar
- [ ] Onglet **Dépenses** dans `/invoices` (composant `ExpensesTab`) → bloqué par FeatureGate

**Compte pro (en trial)**
- [ ] Bandeau "Essai Pro — Xj restants" visible en sidebar
- [ ] Tous les modules Pro accessibles sans mur
- [ ] Avancer manuellement `trial_ends_at` à hier → refresh → l'accès Pro est révoqué

**Compte pro (post-trial)**
- [ ] `trial_ends_at < now()` ET `plan = 'pro'` → comporte comme freemium (vérifier dans `useSubscription` : `effectivePlan = 'freemium'`)

**Compte enterprise / full-access**
- [ ] Aucun bandeau de trial ni de freemium
- [ ] Tous les modules accessibles, aucun `ProBadge` sur les items
- [ ] Si full-access via email override : retirer l'email de `FULL_ACCESS_EMAILS` → refresh → vérifier que l'accès revient au plan réel de la base

### 9.7 Checklist post-déploiement (auth & accès)

À cocher après tout changement touchant `useSubscription`, `FeatureGate`, `AppSidebar` ou les composants MFA :

- [ ] MFA enrollment + challenge testés sur compte de test
- [ ] Création de compte par défaut → `plan = 'freemium'` (trigger `handle_new_user`)
- [ ] FeatureGate bloque correctement les 3 plans
- [ ] Trial Pro de 14j s'initialise correctement
- [ ] Override `FULL_ACCESS_EMAILS` toujours actif pour `lpanxha@gmail.com`
- [ ] Aucun module Pro accessible via URL directe pour un compte freemium
- [ ] Logs auth Cloud sans erreur récurrente

## 10. Vérification des cron jobs (post-déploiement)

Procédure obligatoire après tout déploiement touchant : une edge function planifiée, une migration `pg_cron`, ou un changement d'`anon_key`/URL de fonction.

### 10.1 Inventaire des cron jobs actifs

NexusFlow s'appuie sur les jobs suivants (`pg_cron` + `pg_net`) :

| jobname réel | Fonction edge | Schedule | Rôle métier |
|--------------|---------------|----------|-------------|
| `daily-invoice-reminders` | `invoice-reminders` | `0 7 * * *` (07:00 UTC) | Relances factures niveau 1 + mise en demeure |
| `daily-compliance-reminders` | `compliance-reminders` | `0 7 * * *` | Alertes KYC/UBO/AML expirants |
| `ago-deadlines-daily` | `ago-deadlines` | `0 6 * * *` (06:00 UTC) | Génération AGO (vérifie quotidiennement, agit selon `ago_month`) |

> ⚠️ Les cron jobs sont créés via le **insert tool** (pas via migrations) car ils contiennent l'URL projet et l'anon key — ils ne doivent pas être propagés sur les remix.

### 10.2 Vérification immédiate (à faire après chaque déploiement)

#### Étape 1 — Confirmer l'existence et l'état actif des jobs
```sql
SELECT jobid, jobname, schedule, active, command
FROM cron.job
ORDER BY jobname;
```
- [ ] Les 3 jobs ci-dessus sont présents
- [ ] `active = true` pour chacun
- [ ] Le `schedule` correspond au tableau §10.1
- [ ] L'URL dans `command` pointe bien vers le projet courant (`fkkvnjsgiendzuwpimol`)

#### Étape 2 — Contrôler les dernières exécutions
```sql
SELECT
  j.jobname,
  jrd.start_time,
  jrd.end_time,
  jrd.status,
  jrd.return_message
FROM cron.job j
LEFT JOIN cron.job_run_details jrd ON jrd.jobid = j.jobid
WHERE jrd.start_time > now() - interval '7 days'
ORDER BY jrd.start_time DESC
LIMIT 30;
```
- [ ] Au moins une exécution récente par job quotidien (≤ 24h)
- [ ] `status = 'succeeded'` (pas `failed`)
- [ ] `return_message` ne contient pas d'erreur HTTP (4xx/5xx)

#### Étape 3 — Vérifier les logs côté edge function
Pour chaque function :
- `invoice-reminders` → tool `supabase--edge_function_logs`
- `compliance-reminders` → idem
- `ago-deadlines` → idem (uniquement en janvier)

À rechercher :
- [ ] Une invocation récente avec status 200
- [ ] Aucun stack trace d'erreur dans les 24h
- [ ] Le payload reçu contient bien le timestamp envoyé par `pg_net`

#### Étape 4 — Vérifier les effets métier
| Job | Effet attendu | Requête de vérification |
|-----|---------------|--------------------------|
| `invoice-reminders` | Lignes ajoutées dans `invoice_reminders` | `SELECT count(*) FROM invoice_reminders WHERE sent_at::date = CURRENT_DATE;` |
| `compliance-reminders` | Notifications envoyées (logs) | Vérifier logs + emails reçus si applicable |
| `ago-deadlines` | Deadlines `category = 'ago'` créées | `SELECT count(*) FROM deadlines WHERE category = 'ago' AND created_at::date = CURRENT_DATE;` |

### 10.3 Test manuel d'un cron (sans attendre l'horaire)

Pour valider qu'un job fonctionne **sans attendre 07:00 UTC** :

#### Option A — Invocation directe de la fonction
Via le tool `supabase--curl_edge_functions` ou depuis le frontend (compte admin) :
```bash
curl -X POST 'https://fkkvnjsgiendzuwpimol.supabase.co/functions/v1/invoice-reminders' \
  -H "Authorization: Bearer <ANON_KEY>" \
  -H "Content-Type: application/json" \
  -d '{"time": "manual-test"}'
```
- [ ] Réponse 200
- [ ] Effet métier observé (voir §10.2 étape 4)

#### Option B — Déclencher le job pg_cron immédiatement
```sql
-- Récupérer la commande
SELECT command FROM cron.job WHERE jobname = 'daily-invoice-reminders';

-- Exécuter manuellement le SELECT net.http_post(...) retourné
-- (copier-coller le contenu entre $$ ... $$)
```

### 10.4 Reprogrammer un cron (déploiement d'une nouvelle version)

Si l'URL/anon_key change, ou pour modifier le schedule :

```sql
-- 1. Supprimer l'ancien job
SELECT cron.unschedule('daily-invoice-reminders');

-- 2. Recréer (via insert tool — contient anon_key, ne PAS mettre en migration)
SELECT cron.schedule(
  'daily-invoice-reminders',
  '0 7 * * *',
  $$
  SELECT net.http_post(
    url := 'https://fkkvnjsgiendzuwpimol.supabase.co/functions/v1/invoice-reminders',
    headers := '{"Content-Type": "application/json", "apikey": "<ANON_KEY>"}'::jsonb,
    body := concat('{"time": "', now(), '"}')::jsonb
  ) AS request_id;
  $$
);

-- 3. Vérifier
SELECT * FROM cron.job WHERE jobname = 'daily-invoice-reminders';
```

### 10.5 Désactiver temporairement un cron

Utile pendant une maintenance ou pour stopper une boucle d'erreur :
```sql
-- Désactiver sans supprimer
UPDATE cron.job SET active = false WHERE jobname = 'daily-invoice-reminders';

-- Réactiver
UPDATE cron.job SET active = true WHERE jobname = 'daily-invoice-reminders';
```

### 10.6 Troubleshooting

| Symptôme | Cause probable | Action |
|----------|----------------|--------|
| `cron.job` vide | Extension `pg_cron` non activée | Activer via Cloud → Database → Extensions |
| Job présent mais aucun `job_run_details` | Schedule jamais déclenché OU `active = false` | Vérifier `active`, attendre prochain trigger ou tester manuel §10.3 |
| `status = 'failed'` répété | URL/anon_key invalide, fonction down | Vérifier logs edge + recréer job (§10.4) |
| HTTP 401 dans les logs | Anon key obsolète après rotation | Recréer job avec nouvelle clé (§10.4) |
| HTTP 404 | Fonction supprimée ou renommée | Redéployer la fonction OU recréer job avec nouvelle URL |
| HTTP 500 | Erreur dans la fonction | Lire `supabase--edge_function_logs`, corriger code, redéployer |
| Job s'exécute mais aucun effet métier | Bug dans la fonction (ex : filtre SQL trop strict) | Ajouter logs `console.log` dans la fonction, redéployer, retester |
| Double exécution | Deux jobs avec même `command` | `SELECT jobname FROM cron.job WHERE command LIKE '%invoice-reminders%';` puis unschedule le doublon |
| Décalage horaire suspect | `pg_cron` utilise UTC, pas Europe/Brussels | 07:00 UTC = 08:00 BE hiver / 09:00 BE été — ajuster si besoin métier |

### 10.7 Checklist post-déploiement (cron)

À cocher après tout déploiement impactant les fonctions planifiées :

- [ ] `SELECT count(*) FROM cron.job;` retourne le nombre attendu (3 minimum)
- [ ] Tous les jobs ont `active = true`
- [ ] Aucun `job_run_details.status = 'failed'` dans les 7 derniers jours
- [ ] Logs edge functions : pas de stack trace récent
- [ ] Test manuel §10.3 OK pour les fonctions modifiées
- [ ] Effets métier vérifiés (§10.2 étape 4)
- [ ] Si l'anon key a tourné : tous les jobs recréés avec la nouvelle clé
- [ ] Document inventaire §10.1 à jour si nouveau job ajouté

## 11. Conformité légale belge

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

## 12. Support et escalation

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

## 13. Archivage & gouvernance

- **Code** : versionné automatiquement par Lovable
- **Base de données** : backups automatiques + exports mensuels recommandés
- **Documentation** : ce fichier `DEPLOYMENT.md` est la source de vérité

### Historique des versions

| Date | Version | Notes |
|------|---------|-------|
| 2026-03-11 | v1.0 | Lancement initial — Clients, Deadlines, Invoices, Time Tracking |
| 2026-04-28 | v1.1 | Ajout : Purchase Orders (refonte achat), Suppliers, Credit Notes, MFA, Compliance étendue (AML/UBO/KYC/GDPR), Subscriptions Freemium/Pro/Enterprise, Email AI, Financial Advisor, Setup Wizard, edge functions cron (`invoice-reminders`, `compliance-reminders`, `ago-deadlines`), comptes full-access, mode maintenance UI |
| 2026-04-28 | v1.2 | Audit de cohérence doc ↔ code (voir Annexe A). Corrections : noms réels des cron jobs, suppression référence `/expenses` (route inexistante), clarification absence du template `gdpr-completion` |

---

## Annexe A — Rapport de vérification doc ↔ codebase

> Audit réalisé le 2026-04-28 contre l'état réel du repo et de la base Lovable Cloud.

### Méthode
Inventaire croisé entre `DEPLOYMENT.md` et :
- `supabase/functions/`, `supabase/config.toml`
- `src/hooks/`, `src/components/`, `src/pages/`
- Routes dans `src/App.tsx`
- Table `cron.job` (Lovable Cloud)
- Hook `useSubscription.ts` (override email)

### A.1 Éléments vérifiés conformes ✅

| Élément doc | Réalité codebase | Statut |
|-------------|------------------|--------|
| 8 edge functions listées | `ago-deadlines`, `bce-lookup`, `compliance-reminders`, `extract-client-info`, `financial-advisor`, `invoice-reminders`, `parse-vat-pdf`, `translate-email` | ✅ |
| `verify_jwt = false` configuré | 7/8 fonctions dans `config.toml` (manque `ago-deadlines` — défaut false acceptable) | ✅ |
| `FULL_ACCESS_EMAILS = ["lpanxha@gmail.com"]` | Présent ligne 18 de `useSubscription.ts` | ✅ |
| Plans `freemium / pro / enterprise` | Type `SubscriptionPlan` en ligne 6 | ✅ |
| Composants MFA (`MfaEnroll`, `MfaChallenge`) | Présents, `MfaEnroll` monté dans `SettingsPage` ligne 132 | ✅ |
| Pages publiques `/terms /privacy /cookies /contact /status` | Toutes présentes dans `src/pages/` et routées | ✅ |
| Hooks compliance/audit/gdpr | `useAuditLog`, `useAuditedMutation`, `useComplianceReminders`, `useGdprRequests` | ✅ |
| Composants `FeatureGate`, `UpgradeModal`, `CookieConsent`, `MaintenanceBanner` | Tous présents | ✅ |
| Page `/admin` derrière `AdminRoute` | Confirmé `src/App.tsx` ligne 71 | ✅ |
| Page `/select-plan`, `/onboarding` | Confirmées (lignes 60-61) | ✅ |
| Cron jobs actifs | 3 jobs (`active = true`) en base | ✅ |

### A.2 Discrepancies corrigées dans cette révision

| # | Doc (avant) | Réalité | Correction appliquée |
|---|-------------|---------|----------------------|
| 1 | jobname `invoice-reminders-daily` | `daily-invoice-reminders` | §10 mis à jour partout |
| 2 | jobname `compliance-reminders-daily` | `daily-compliance-reminders` | §10 mis à jour |
| 3 | jobname `ago-deadlines-yearly` (`0 2 1 1 *`) | `ago-deadlines-daily` (`0 6 * * *`) | Schedule + nom corrigés |
| 4 | Route `/expenses` mentionnée | N'existe pas (`ExpensesTab` est un onglet dans `/invoices`) | §9.6 reformulé |
| 5 | Template email `gdpr-completion` | Non seedé en base | §6.2 clarifie : composer manuel via `EmailComposer` |

### A.3 Points d'attention non bloquants

| Point | Recommandation |
|-------|----------------|
| `ago-deadlines` absent de `supabase/config.toml` | Optionnel — ajouter `[functions.ago-deadlines]` + `verify_jwt = false` pour cohérence |
| Page `/admin` n'expose pas l'`audit_log` en UI | OK pour MVP — la doc §6.5 propose déjà la requête SQL alternative |
| Aucun template email seedé pour les notifications RGPD | Créer 3 templates système (`gdpr-access-completed`, `gdpr-erasure-completed`, `gdpr-rejected`) lors d'une prochaine itération |
| `FULL_ACCESS_EMAILS` est un array de 1 seul email | OK — tout ajout futur suit la procédure §9.5 |

### A.4 Procédure de re-vérification

À ré-exécuter trimestriellement ou après tout changement structurel majeur :

1. `ls supabase/functions/` → comparer avec §5 et §10.1
2. `grep "FULL_ACCESS_EMAILS" src/hooks/useSubscription.ts` → confirmer §8 et §9.5
3. `grep -E "<Route\s+path" src/App.tsx` → confirmer §9.6 et tous les chemins cités
4. `SELECT jobname, schedule, active FROM cron.job;` → confirmer §10.1
5. `cat supabase/config.toml` → confirmer settings edge functions
6. Mettre à jour cette annexe avec la date d'audit et corriger les écarts


---

## Annexe B — Smoke-test post-déploiement (≤ 10 min)

Checklist rapide à exécuter immédiatement après chaque publish (frontend) ou déploiement edge functions / migration.

### B.1 Health check applicatif

| # | Vérification | Méthode | Attendu |
|---|--------------|---------|---------|
| 1 | App répond | `curl -I https://<domaine>/` | `HTTP/2 200` |
| 2 | Page `/status` | Ouvrir `/status` dans le navigateur | Tous indicateurs verts |
| 3 | Login fonctionne | Se connecter avec un compte de test | Redirection `/dashboard` sans erreur console |
| 4 | Dashboard charge | Observer le réseau | Aucun 4xx/5xx sur requêtes Supabase |
| 5 | Maintenance OFF | Vérifier `MaintenanceBanner` non visible | Bannière absente sauf si voulu |

### B.2 Validation cron / edge functions

```sql
-- 1. Les 3 jobs sont actifs
SELECT jobname, schedule, active FROM cron.job
WHERE jobname IN ('daily-invoice-reminders','daily-compliance-reminders','ago-deadlines-daily');
-- Attendu : 3 lignes, active = true

-- 2. Dernières exécutions sans échec (24 h)
SELECT j.jobname, d.status, d.return_message, d.start_time
FROM cron.job_run_details d
JOIN cron.job j ON j.jobid = d.jobid
WHERE d.start_time > now() - interval '24 hours'
ORDER BY d.start_time DESC LIMIT 20;
-- Attendu : status = 'succeeded' pour chaque run
```

Test manuel d'une edge function critique :

```bash
curl -i -X POST \
  -H "Authorization: Bearer $SUPABASE_ANON_KEY" \
  -H "Content-Type: application/json" \
  https://<project-ref>.supabase.co/functions/v1/daily-invoice-reminders \
  -d '{"dryRun": true}'
# Attendu : 200 + JSON { processed: N }
```

Consulter les logs si échec : Lovable Cloud → Edge Functions → Logs.

### B.3 Vérification rôles & permissions

```sql
-- 1. RLS active sur les tables sensibles
SELECT tablename, rowsecurity FROM pg_tables
WHERE schemaname = 'public'
  AND tablename IN ('clients','invoices','purchase_orders','credit_notes',
                    'kyc_documents','aml_assessments','ubo_records',
                    'audit_log','gdpr_data_requests','user_roles','subscriptions');
-- Attendu : rowsecurity = true partout

-- 2. Pas de rôle stocké hors user_roles
SELECT column_name FROM information_schema.columns
WHERE table_schema='public' AND column_name='role' AND table_name <> 'user_roles';
-- Attendu : 0 ligne

-- 3. Au moins un admin existe
SELECT count(*) FROM public.user_roles WHERE role = 'admin';
-- Attendu : >= 1
```

Tests fonctionnels manuels (compte non-admin) :

- [ ] Accès `/admin` refusé (redirection)
- [ ] `FeatureGate` premium déclenche `UpgradeModal` sur un compte freemium
- [ ] Email présent dans `FULL_ACCESS_EMAILS` accède aux fonctions Pro sans modal
- [ ] Création de facture incrémente `next_invoice_number` (format `YYYY-NNN`)
- [ ] Suppression d'une facture `sent` est refusée (trigger `prevent_delete_sent_invoices`)

### B.4 Critère de Go / No-Go

✅ **Go** : toutes cases B.1-B.3 vertes, aucun 5xx dans les logs des 15 dernières minutes.
🛑 **No-Go** : rollback selon §2.4 (Rollback steps) et ouvrir un incident.

---

## Annexe C — Smoke-test fonctionnel post-déploiement (≤ 15 min)

Parcours utilisateur à exécuter manuellement après chaque mise en production majeure, avec un compte de test dédié (non-admin, plan freemium ou pro selon les flows).

### C.1 Authentification & session

| # | Étape | Résultat attendu |
|---|-------|------------------|
| 1 | Aller sur `/auth`, se connecter (email/mot de passe) | Redirection `/dashboard`, profil chargé |
| 2 | Recharger la page (F5) | Session persistée, pas de retour vers `/auth` |
| 3 | Login Google (si compte de test OAuth) | Callback OK, profil créé via `handle_new_user` |
| 4 | Se déconnecter depuis le menu | Retour `/auth`, session purgée (localStorage) |
| 5 | Tenter `/dashboard` sans session | Redirection `/auth` |

### C.2 CRUD Clients

| # | Étape | Résultat attendu |
|---|-------|------------------|
| 1 | `/clients` → "Nouveau client" → remplir BCE `0810.002.291` | Auto-fill via Firecrawl (nom, NACE, adresse) |
| 2 | Sauvegarder | Client visible dans la liste, `created_by = auth.uid()` |
| 3 | Ouvrir le client → onglet Compliance | `client_compliance` initialisé (KYC `not_started`) |
| 4 | Ajouter un contact secondaire | Ligne dans `contact_persons`, `is_primary = false` |
| 5 | Modifier les coordonnées et sauvegarder | `updated_at` mis à jour, toast succès |
| 6 | Supprimer un client de test | Disparaît, RLS bloque la lecture par autre user |

### C.3 Deadlines & sous-tâches

| # | Étape | Résultat attendu |
|---|-------|------------------|
| 1 | `/deadlines` → "Nouvelle échéance" → choisir un template système (ex: TVA trimestrielle) | Champs pré-remplis (catégorie, fréquence) |
| 2 | Lier au client de test, due date `+7j`, sauvegarder | Apparaît dans la vue "Pending" par défaut |
| 3 | Ajouter 2 sous-tâches via panneau latéral | Insertions dans `tasks`, ordre conservé |
| 4 | Cocher la 1ère sous-tâche | `status = 'done'`, progression visible |
| 5 | Marquer l'échéance comme "Completed" | `completed_at` rempli, sort de la vue Pending |
| 6 | Vérifier notification 7-day upcoming sur le dashboard | Carte présente jusqu'à dismissal local |

### C.4 Timesheets

| # | Étape | Résultat attendu |
|---|-------|------------------|
| 1 | `/timesheets` → ajouter une entrée manuelle (1h, billable, client de test) | Ligne créée, `duration_minutes = 60` |
| 2 | Démarrer/arrêter le timer en direct (30 sec) | Entrée auto, `start_time` & `end_time` cohérents |
| 3 | Filtrer par client | Affiche uniquement les entrées du client |
| 4 | Marquer une entrée non facturable | `billable = false`, exclue du total facturable |

### C.5 Création de facture (lifecycle complet)

| # | Étape | Résultat attendu |
|---|-------|------------------|
| 1 | `/invoices` → "Nouvelle facture" → client de test + 2 lignes | Brouillon créé, `invoice_number` au format `YYYY-NNN` |
| 2 | Importer une entrée timesheet non facturée | Ligne ajoutée, `time_entry_id` lié, marquée `invoiced = true` à l'envoi |
| 3 | Aperçu PDF (canvas pdfjs-dist) | OGM, IBAN en blocs de 4, BIC sur ligne séparée, QR EPC |
| 4 | Passer en statut `sent` | Édition/suppression bloquées (trigger `prevent_delete_sent_invoices`) |
| 5 | Tester suppression d'une facture `sent` | Erreur SQL `Cannot delete an invoice with status sent` |
| 6 | Créer une note de crédit partielle | `CN-YYYY-NNN`, lien `invoice_id` correct |
| 7 | Marquer la facture `paid` | Sort des relances automatiques (`daily-invoice-reminders`) |

### C.6 Demande GDPR

| # | Étape | Résultat attendu |
|---|-------|------------------|
| 1 | Sur la fiche client → "Demande RGPD" → type `access` | Insertion dans `gdpr_data_requests`, status `pending` |
| 2 | Vérifier l'enregistrement audit (`useAuditedMutation`) | Ligne dans `audit_log` avec `action = 'gdpr_request_created'` |
| 3 | Marquer la demande `completed` + envoyer email manuel via `EmailComposer` | `completion_date` rempli, ligne `client_correspondence` créée |
| 4 | Tester type `erasure` | Vérifier blocage si holds légaux actifs (factures < 7 ans) |
| 5 | Tenter de modifier/supprimer une ligne `audit_log` | Refusé (RLS : aucune policy UPDATE/DELETE) |

### C.7 Critère Go / No-Go

✅ **Go** : C.1 à C.6 sans erreur console, toutes les insertions DB respectent RLS, audit_log enrichi.
🛑 **No-Go** : tout flow critique (auth, facturation, RGPD) cassé → rollback selon §2.4 et incident.

> 💡 Astuce : exécuter ce parcours sur 2 comptes simultanés (un freemium + un dans `FULL_ACCESS_EMAILS`) pour valider en parallèle le `FeatureGate` Premium et l'override email.

---

## Annexe D — Politique de versioning & étiquetage des rollbacks

Cette annexe formalise comment **tagger** chaque release pour cartographier rapidement : version applicative ↔ migration DB ↔ point de restauration ↔ snapshot Lovable.

### D.1 Schéma de version

Format : **`vMAJOR.MINOR.PATCH[-suffix]`** (SemVer adapté)

- **MAJOR** : breaking change (refactor RLS, changement plan tarifaire, route renommée)
- **MINOR** : nouvelle feature non breaking (nouveau module, nouvelle edge function)
- **PATCH** : correctifs, ajustements UI, copy
- **suffix** (optionnel) : `rc.1`, `hotfix.1`, `rollback-from-v1.4.0`

Exemple courant :
```
v1.5.0          → release standard
v1.5.1          → patch
v1.6.0-rc.1     → release candidate
v1.5.2-hotfix.1 → correctif urgent en prod
```

### D.2 Convention de tag Git

Chaque déploiement crée **un tag Git annoté** sur le commit publié :

```bash
git tag -a v1.5.0 -m "Release v1.5.0 — Credit Notes module + MFA enrollment"
git push origin v1.5.0
```

Le message **DOIT** contenir :
1. Résumé en 1 ligne
2. Liste des modules touchés
3. Référence(s) migration(s) appliquée(s) — voir §D.3
4. Référence snapshot Lovable (timestamp History)

Modèle :
```
Release v1.5.0 — Credit Notes + MFA

Modules: invoicing, auth, audit
Migrations:
  - 20260120103000_add_credit_notes.sql
  - 20260120104500_mfa_factors_table.sql
Lovable snapshot: 2026-01-20T11:42:00Z
Edge functions deployed: send-credit-note, mfa-verify
```

### D.3 Mapping version ↔ migration ↔ snapshot

Maintenir un **registre centralisé** dans le repo : `RELEASES.md` (à la racine).

Table à mettre à jour à **chaque** déploiement :

| Version | Date | Commit SHA | Migrations appliquées | Snapshot Lovable | Restore point DB | Notes |
|---------|------|------------|------------------------|------------------|------------------|-------|
| v1.5.0  | 2026-01-20 | `a3f9c12` | `20260120103000`, `20260120104500` | `2026-01-20T11:42:00Z` | `pre_v1.5.0_2026-01-20` | Credit Notes + MFA |
| v1.4.2  | 2026-01-15 | `e7d2b88` | aucune | `2026-01-15T09:10:00Z` | `pre_v1.4.2_2026-01-15` | Hotfix invoice PDF |
| v1.4.1  | 2026-01-10 | `b1c4a55` | `20260110140000` | `2026-01-10T14:30:00Z` | `pre_v1.4.1_2026-01-10` | Audit log retention |

Règles :
- **Une ligne par release** publiée (jamais de réécriture rétroactive)
- Les rollbacks ajoutent une **nouvelle** ligne (jamais de suppression)
- Migrations listées par **timestamp préfixe** (sans le `.sql`)

### D.4 Étiquetage des points de restauration DB

Avant **toute migration en production**, créer un point de restauration nommé :

```
pre_<version_cible>_<YYYY-MM-DD>
```

Exemples : `pre_v1.5.0_2026-01-20`, `pre_v1.5.2-hotfix.1_2026-01-22`

Procédure :
1. Lovable Cloud → Database → **Backups** → Create restore point
2. Copier le label exact dans `RELEASES.md` colonne "Restore point DB"
3. Procéder à la migration

Rétention : conserver **au minimum 5 points** ou **30 jours** glissants.

### D.5 Étiquetage rollback

Un rollback **n'est jamais une suppression** : c'est une **nouvelle release** taggée explicitement.

Format : `vX.Y.Z-rollback-from-vA.B.C`

```bash
# Rollback de v1.5.0 vers v1.4.2
git revert <commit-range>
git tag -a v1.5.1-rollback-from-v1.5.0 -m "Rollback v1.5.0 → état v1.4.2

Cause: régression critique flow facturation (issue #142)
Restore point DB utilisé: pre_v1.5.0_2026-01-20
Migrations annulées: 20260120103000, 20260120104500
Snapshot Lovable restauré: 2026-01-20T11:42:00Z"

git push origin v1.5.1-rollback-from-v1.5.0
```

Ajouter une ligne dans `RELEASES.md` :

| v1.5.1-rollback-from-v1.5.0 | 2026-01-20 21:00 | `f8e3a44` | RESTORED to `pre_v1.5.0_2026-01-20` | nouvelle baseline | n/a | Rollback v1.5.0 — issue #142 |

### D.6 Cycle complet de déploiement (résumé)

```
1. PR mergée  →  CI verte
2. Créer restore point DB : pre_<version>_<date>
3. Snapshot Lovable (History tab)
4. Appliquer migrations (Lovable Cloud)
5. Déployer edge functions modifiées
6. Publish frontend (Lovable → Publish)
7. Smoke-tests Annexes B & C
8. Si OK : git tag vX.Y.Z + push + update RELEASES.md
9. Si KO : git tag vX.Y.(Z+1)-rollback-from-vX.Y.Z + restore + update RELEASES.md
```

### D.7 Vérification post-tag

```bash
# Confirmer que le tag pointe sur le commit déployé
git show v1.5.0 --no-patch --format="%H %s"

# Lister les 10 dernières releases
git tag --sort=-creatordate | head -10

# Diff entre 2 versions
git log --oneline v1.4.2..v1.5.0
```

Et côté DB :
```sql
-- Confirmer la migration en tête
SELECT version FROM supabase_migrations.schema_migrations
ORDER BY version DESC LIMIT 5;
```

> 📌 Le fichier `RELEASES.md` est la **source de vérité unique** en cas d'incident : version courante, version précédente saine, et restore point associé doivent y être lisibles en < 30 secondes.

---

## Annexe E — Preflight automatisé (env vars & secrets)

Script Node natif (zéro dépendance) qui valide l'environnement **avant** toute migration ou déploiement edge function. À intégrer dans la CI ou à exécuter manuellement.

### E.1 Localisation

`scripts/preflight.mjs` — exécuté avec Node 18+ (déjà disponible dans le sandbox Lovable).

### E.2 Lancer le check

```bash
node scripts/preflight.mjs              # mode humain (couleurs + emoji)
node scripts/preflight.mjs --json       # sortie machine pour CI / Slack
node scripts/preflight.mjs --strict     # warnings = échec (exit 3)
```

Codes de sortie :
- `0` → ✅ Tout est OK, **migration autorisée**
- `1` → ❌ Secret/env var requis manquant ou format invalide
- `2` → 🌐 Backend injoignable ou unhealthy (cf. Annexe B.1)
- `3` → ⚠️ Warning(s) en mode `--strict`

### E.3 Ce que le script vérifie

| Catégorie | Vérification | Source |
|-----------|--------------|--------|
| Frontend env | `VITE_SUPABASE_URL` présent et au format `https://*.supabase.co` | `.env` |
| Frontend env | `VITE_SUPABASE_PUBLISHABLE_KEY` au format JWT 3-segments | `.env` |
| Frontend env | `VITE_SUPABASE_PROJECT_ID` (ref) ≥ 20 chars alphanum | `.env` |
| Runtime | `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_DB_URL`, `SUPABASE_PUBLISHABLE_KEY` | Edge runtime |
| Runtime | `LOVABLE_API_KEY` (AI Gateway) | Edge runtime |
| Runtime | `FIRECRAWL_API_KEY` (connecteur BCE/KBO) | Edge runtime |
| Backend | `GET /auth/v1/health` → 200 | Lovable Cloud |
| Migrations | `supabase/migrations/*.sql` listés (3 derniers affichés) | repo |
| Config | `supabase/config.toml` présent et contient `project_id` | repo |

### E.4 Intégration dans le workflow de déploiement

Insérer **avant l'étape 4** du cycle de déploiement (cf. Annexe D.6) :

```
1. PR mergée → CI verte
2. Restore point DB
3. Snapshot Lovable
3.5 ▶ node scripts/preflight.mjs   ← AJOUT (bloque si exit ≠ 0)
4. Appliquer migrations
5. Déployer edge functions
...
```

### E.5 Étendre le script

Pour ajouter un nouveau secret requis (ex: `SENDGRID_API_KEY`), éditer la constante `RUNTIME_SECRETS` en haut de `scripts/preflight.mjs` :

```js
const RUNTIME_SECRETS = [
  // ...existants
  { name: "SENDGRID_API_KEY", required: true, managed: false, purpose: "envoi email transactionnel" },
];
```

Pour ajouter un nouveau pattern de validation frontend, étendre `FRONTEND_ENV` avec une `pattern` regex.

### E.6 Source de vérité

Toute liste de secrets ajoutée à l'app **DOIT** être reflétée dans :
1. `scripts/preflight.mjs` (validation automatique)
2. §2.2 (Required env vars) de ce DEPLOYMENT.md (documentation humaine)

Sans cette double mise à jour, un secret manquant en prod ne sera détecté qu'**après** déploiement.

---

## Annexe F — Règles : migrations inverses (down) vs restore-from-backup

Cette annexe définit **sans ambiguïté** quand un rollback peut se faire via un script SQL inverse (réversible) et quand un restore depuis backup est la **seule** option sûre.

### F.1 Principe directeur

> Une migration est **réversible** si et seulement si l'inverse peut être joué **sans perte de donnée utilisateur ni inconsistance référentielle**, idempotent, et testable en staging.

Si l'une de ces 3 conditions échoue → **restore obligatoire**.

### F.2 Matrice de décision

| Type de changement | Réversible via SQL inverse ? | Décision |
|---------------------|------------------------------|----------|
| `CREATE TABLE` (nouvelle, vide ou peu remplie) | ✅ Oui — `DROP TABLE` | **Down script** |
| `ADD COLUMN` nullable, sans default backfillé | ✅ Oui — `DROP COLUMN` | **Down script** |
| `ADD COLUMN NOT NULL` avec backfill | ⚠️ Partiel — perd la donnée backfillée | **Down script** acceptable si backfill recalculable |
| `CREATE INDEX` / `CREATE TRIGGER` | ✅ Oui — `DROP INDEX/TRIGGER` | **Down script** |
| `CREATE FUNCTION` / `CREATE POLICY` | ✅ Oui — `DROP …` ou réinstaller version N-1 | **Down script** |
| `ALTER COLUMN TYPE` (élargissement : `int → bigint`, `varchar(50) → text`) | ✅ Oui — sauf si valeurs hors plage cible | **Down script** |
| `ALTER COLUMN TYPE` (rétrécissement) | 🛑 Non — perte garantie | **Restore obligatoire** |
| `DROP COLUMN` | 🛑 Non — donnée perdue irréversiblement | **Restore obligatoire** |
| `DROP TABLE` | 🛑 Non — donnée perdue irréversiblement | **Restore obligatoire** |
| `RENAME COLUMN` / `RENAME TABLE` | ✅ Oui — rename inverse | **Down script** |
| Modification d'`enum` (ajout valeur) | ✅ Oui — `ALTER TYPE … RENAME/DROP VALUE` (pg14+) | **Down script** |
| Modification d'`enum` (suppression valeur déjà utilisée) | 🛑 Non — lignes orphelines | **Restore obligatoire** |
| `UPDATE` massif modifiant données métier (factures, paiements) | 🛑 Non — état précédent perdu | **Restore obligatoire** |
| Migration de données (ex: split d'une colonne en deux) | ⚠️ Réversible si formule inverse déterministe ET testée | **Down script** seulement si test E2E vert en staging |
| Suppression d'une `RLS policy` | ✅ Oui — réinstaller la policy | **Down script** |
| Ajout d'une `FK constraint` | ✅ Oui — `DROP CONSTRAINT` | **Down script** |
| Suppression d'une `FK` qui a empêché des inserts orphelins | ⚠️ Réversible mais nécessite nettoyage préalable | **Down script** + script de nettoyage |
| Modification d'un `cron job` (`pg_cron`) | ✅ Oui — `cron.unschedule` + recréer ancien | **Down script** |
| Migration touchant `auth.*`, `storage.*`, `realtime.*` | 🛑 Interdit en premier lieu (cf. règles globales) | N/A |

### F.3 Règles absolues

**🛑 RESTORE OBLIGATOIRE** dans tous les cas suivants :

1. La migration **supprime** une colonne, table, type, ou index utilisé en lecture/écriture.
2. La migration **transforme** des données de manière **non bijective** (perte d'information).
3. La migration a tourné en prod **plus de 15 minutes** avec du trafic utilisateur écrivant sur les tables impactées (donnée nouvelle non rejouable par le down).
4. La migration touche des **tables financières figées** (`invoices` au statut `sent/paid`, `credit_notes`, `purchase_orders` envoyés, `audit_log`) — ces tables ont un caractère légal (conservation 7-10 ans).
5. Plusieurs migrations ont été appliquées dans la même fenêtre et **au moins une** est non réversible.
6. Le down script n'a **pas été testé** en staging au préalable.

**✅ DOWN SCRIPT AUTORISÉ** uniquement si **toutes** ces conditions sont vraies :

1. Le changement est purement structurel (DDL) **OU** la transformation de donnée est strictement bijective et déterministe.
2. La migration est **récente** (< 15 min en prod, ou aucune écriture utilisateur sur les tables impactées depuis l'application).
3. Le down a été **testé end-to-end** en staging avec un dump de prod.
4. Le down est **idempotent** (rejouable sans erreur s'il échoue à mi-parcours).
5. Le down ne touche **aucune** table de la liste § F.3 point 4.

### F.4 Convention de fichier `down`

Pour chaque migration `up` réversible, créer un fichier compagnon dans `supabase/migrations-down/` avec le **même timestamp** :

```
supabase/migrations/20260120103000_add_credit_notes.sql
supabase/migrations-down/20260120103000_add_credit_notes.down.sql
```

En-tête obligatoire :

```sql
-- DOWN MIGRATION for 20260120103000_add_credit_notes.sql
-- Reversible: YES
-- Tested in staging: 2026-01-19 (commit a3f9c12)
-- Data loss risk: NONE (table was created empty)
-- Max safe rollback window: 24h after deploy
BEGIN;
DROP TABLE IF EXISTS public.credit_note_lines;
DROP TABLE IF EXISTS public.credit_notes;
DROP FUNCTION IF EXISTS public.next_credit_note_number(uuid);
COMMIT;
```

Si la migration est **non réversible**, créer quand même le fichier compagnon avec :

```sql
-- DOWN MIGRATION for 20260120103000_drop_legacy_field.sql
-- Reversible: NO — restore from backup required
-- Reason: DROP COLUMN clients.legacy_field destroys 12,453 rows of data.
-- Restore procedure: see DEPLOYMENT.md §2.4 (Rollback steps) + Annexe F.5
SELECT 1; -- intentional no-op, do not execute
```

### F.5 Procédure de restore depuis backup

Quand le down script n'est pas autorisé :

1. **Annoncer la maintenance** (toggle `MaintenanceBanner` admin → §10 ops).
2. Identifier le restore point dans `RELEASES.md` (cf. Annexe D.4) — format `pre_<version>_<date>`.
3. Lovable Cloud → Database → **Backups** → Sélectionner le point → **Restore**.
4. Re-déployer l'edge functions correspondant à la version cible (le code DB et les functions doivent être cohérents).
5. Re-publier le frontend sur le tag Git de la version cible.
6. Exécuter Annexes B (smoke health) + C (smoke fonctionnel) sur compte de test.
7. Désactiver `MaintenanceBanner`.
8. Ajouter une ligne `vX.Y.Z-rollback-from-vA.B.C` dans `RELEASES.md` (cf. Annexe D.5).
9. Communiquer aux utilisateurs (perte éventuelle de données entre snapshot et rollback à documenter).

⏱ **Temps cible** : < 30 min entre décision de rollback et fin de smoke-tests post-restore.

### F.6 Arbre de décision express

```
Le déploiement est cassé.
│
├─ Le bug est dans le frontend uniquement ?
│   └─ Oui → revert tag Git + re-publish (Annexe D.6 step 6). Pas de DB action.
│
├─ La migration touche auth/storage/realtime ?
│   └─ Oui → restore obligatoire (jamais toucher ces schémas en down).
│
├─ La migration a-t-elle modifié/supprimé des données ?
│   ├─ Oui → restore obligatoire (Annexe F.5).
│   └─ Non → continuer ↓
│
├─ Un fichier .down.sql testé en staging existe ?
│   ├─ Non → restore obligatoire.
│   └─ Oui → continuer ↓
│
├─ Moins de 15 min depuis l'application ET aucune écriture critique ?
│   ├─ Non → restore (donnée nouvelle non rejouable par le down).
│   └─ Oui → exécuter le down script (Annexe F.4).
│
└─ Toujours suivre la procédure §2.4 + maj RELEASES.md (Annexe D.5).
```

> 📌 **Règle d'or** : en cas de doute, **restore**. Une heure de downtime supplémentaire est moins coûteuse qu'une perte de donnée client (factures, KYC, audit log).

---

## Annexe G — Vérification DB post-migration (RLS & policies)

À exécuter **systématiquement** après chaque migration pour confirmer que RLS est actif partout et que les policies attendues existent. Toutes les requêtes sont en lecture seule.

### G.1 Toutes les tables `public` ont RLS activée

```sql
-- 🛑 Doit retourner 0 ligne
SELECT schemaname, tablename, rowsecurity
FROM pg_tables
WHERE schemaname = 'public'
  AND rowsecurity = false;
```

> Si une ligne sort → `ALTER TABLE public.<table> ENABLE ROW LEVEL SECURITY;` via migration immédiate.

### G.2 Toutes les tables ont au moins une policy

```sql
-- 🛑 Doit retourner 0 ligne (RLS active sans policy = tout bloqué)
SELECT t.tablename
FROM pg_tables t
LEFT JOIN pg_policies p
  ON p.schemaname = t.schemaname AND p.tablename = t.tablename
WHERE t.schemaname = 'public'
  AND t.rowsecurity = true
  AND p.policyname IS NULL;
```

### G.3 Inventaire complet des policies par table

```sql
SELECT tablename, policyname, cmd AS command, roles,
       qual AS using_expression, with_check
FROM pg_policies
WHERE schemaname = 'public'
ORDER BY tablename, cmd;
```

### G.4 Détection de policies trop permissives

```sql
-- ⚠️ Lignes suspectes : USING/CHECK = 'true' sans rôle restreint
SELECT tablename, policyname, cmd, roles, qual, with_check
FROM pg_policies
WHERE schemaname = 'public'
  AND (qual = 'true' OR with_check = 'true')
  AND NOT (
    -- Exceptions documentées :
    (tablename = 'app_settings' AND cmd = 'SELECT') OR
    (tablename = 'contact_messages' AND cmd = 'INSERT')
  );
```

### G.5 Tables sensibles — checklist obligatoire

Toutes ces tables **DOIVENT** avoir RLS active + policy `auth.uid() = created_by` (ou équivalent has_role pour admin).

```sql
SELECT t.tablename, t.rowsecurity,
       count(p.policyname) AS policy_count
FROM pg_tables t
LEFT JOIN pg_policies p ON p.tablename = t.tablename AND p.schemaname = t.schemaname
WHERE t.schemaname = 'public'
  AND t.tablename IN (
    'clients','client_compliance','client_correspondence','client_notes',
    'invoices','invoice_lines','credit_notes','credit_note_lines',
    'purchase_orders','purchase_order_lines','suppliers',
    'kyc_documents','aml_assessments','ubo_records','client_acceptance',
    'audit_log','gdpr_data_requests','expenses','time_entries',
    'tasks','deadlines','documents','contact_persons',
    'subscriptions','user_roles','profiles','company_profiles'
  )
GROUP BY t.tablename, t.rowsecurity
ORDER BY t.tablename;
-- ✅ Attendu : rowsecurity = true ET policy_count >= 1 pour CHAQUE table
```

### G.6 Tables append-only (audit/legal hold)

`audit_log`, `invoice_reminders`, `contact_messages` ne doivent **JAMAIS** avoir de policy UPDATE ou DELETE.

```sql
-- 🛑 Doit retourner 0 ligne
SELECT tablename, policyname, cmd
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename IN ('audit_log','invoice_reminders','contact_messages')
  AND cmd IN ('UPDATE','DELETE');
```

### G.7 Aucune colonne `role` hors `user_roles`

```sql
-- 🛑 Doit retourner 0 ligne (les rôles ne se stockent que dans user_roles)
SELECT table_schema, table_name, column_name
FROM information_schema.columns
WHERE table_schema = 'public'
  AND column_name = 'role'
  AND table_name <> 'user_roles';
```

### G.8 Triggers critiques présents

```sql
SELECT event_object_table AS table, trigger_name, event_manipulation, action_timing
FROM information_schema.triggers
WHERE trigger_schema = 'public'
ORDER BY event_object_table;
-- Vérifier la présence de :
--  • prevent_delete_sent_invoices sur invoices (BEFORE DELETE)
--  • on_auth_user_created sur auth.users → handle_new_user (AFTER INSERT)
--  • update_updated_at_column sur tables avec updated_at
```

### G.9 Functions SECURITY DEFINER ont `search_path` fixé

```sql
-- 🛑 Toute function SECURITY DEFINER doit avoir SET search_path
SELECT n.nspname AS schema, p.proname AS function,
       pg_get_function_identity_arguments(p.oid) AS args,
       p.prosecdef AS security_definer,
       p.proconfig AS config
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.prosecdef = true
  AND (p.proconfig IS NULL
       OR NOT EXISTS (SELECT 1 FROM unnest(p.proconfig) c WHERE c LIKE 'search_path=%'));
-- Doit retourner 0 ligne
```

### G.10 Storage buckets — privacité

```sql
-- 🛑 Buckets contenant des données client doivent rester privés
SELECT id, name, public
FROM storage.buckets
WHERE id IN ('kyc-documents','deadline-documents','client-documents','expense-documents');
-- Attendu : public = false partout
-- Seul company-logos peut être public = true
```

### G.11 Index uniques sur les numéros séquentiels

```sql
-- Vérifier l'unicité par utilisateur des numéros invoice/credit-note/PO
SELECT indexrelname AS index_name, idx_scan AS scans
FROM pg_stat_user_indexes
WHERE schemaname = 'public'
  AND relname IN ('invoices','credit_notes','purchase_orders');
```

### G.12 Cron jobs actifs

```sql
SELECT jobname, schedule, active, command
FROM cron.job
ORDER BY jobname;
-- Attendu : daily-invoice-reminders, daily-compliance-reminders, ago-deadlines-daily
-- Tous active = true
```

### G.13 Script complet — exécution rapide

Pour une vérification "tout-en-un", lancer ce one-shot :

```sql
DO $$
DECLARE
  v_no_rls int;
  v_no_policy int;
  v_role_leak int;
  v_perm int;
  v_audit_writable int;
BEGIN
  SELECT count(*) INTO v_no_rls
    FROM pg_tables WHERE schemaname='public' AND rowsecurity=false;

  SELECT count(*) INTO v_no_policy
    FROM pg_tables t LEFT JOIN pg_policies p
      ON p.schemaname=t.schemaname AND p.tablename=t.tablename
    WHERE t.schemaname='public' AND t.rowsecurity=true AND p.policyname IS NULL;

  SELECT count(*) INTO v_role_leak
    FROM information_schema.columns
    WHERE table_schema='public' AND column_name='role' AND table_name<>'user_roles';

  SELECT count(*) INTO v_perm
    FROM pg_policies
    WHERE schemaname='public' AND (qual='true' OR with_check='true')
      AND NOT (tablename IN ('app_settings','contact_messages'));

  SELECT count(*) INTO v_audit_writable
    FROM pg_policies
    WHERE schemaname='public'
      AND tablename IN ('audit_log','invoice_reminders','contact_messages')
      AND cmd IN ('UPDATE','DELETE');

  RAISE NOTICE '── DB Verification ──';
  RAISE NOTICE 'Tables sans RLS         : % (attendu 0)', v_no_rls;
  RAISE NOTICE 'Tables sans policy      : % (attendu 0)', v_no_policy;
  RAISE NOTICE 'Colonnes role leak      : % (attendu 0)', v_role_leak;
  RAISE NOTICE 'Policies trop permissives: % (attendu 0)', v_perm;
  RAISE NOTICE 'Audit log mutable       : % (attendu 0)', v_audit_writable;

  IF v_no_rls + v_no_policy + v_role_leak + v_perm + v_audit_writable > 0 THEN
    RAISE EXCEPTION '❌ Verification FAILED — voir messages ci-dessus';
  ELSE
    RAISE NOTICE '✅ All checks passed';
  END IF;
END $$;
```

### G.14 Linter automatique

Compléter cette vérification manuelle par le linter Supabase intégré (Lovable Cloud → Database → Linter) qui détecte automatiquement RLS désactivée, functions sans `search_path`, vues `SECURITY DEFINER`, etc.

> 📌 Toute migration **doit** passer §G.13 (exit sans exception) **ET** §G.14 (linter sans warning critique) avant de tagger la release dans `RELEASES.md` (cf. Annexe D.3).

---

## Annexe H — CI: vérification DB automatisée

Pour empêcher qu'une migration introduisant une faille (RLS désactivée, policy trop permissive, `audit_log` mutable, bucket privé exposé, etc.) ne soit taguée en production, le script **`scripts/verify-db.mjs`** exécute le bloc one-shot de §G.13 contre la base réelle et **fait échouer le build** au moindre écart.

### H.1 Prérequis

- `psql` disponible dans l'environnement CI (préinstallé sur les runners Lovable Cloud)
- Variable d'environnement `SUPABASE_DB_URL` (secret managé) injectée pour le job

### H.2 Usage local

```bash
node scripts/verify-db.mjs           # rapport humain
node scripts/verify-db.mjs --json    # sortie machine pour CI
```

### H.3 Exit codes

| Code | Signification | Action CI |
|------|---------------|-----------|
| `0` | Toutes les vérifications passent | ✅ Continuer (tag autorisé) |
| `1` | Au moins une check de sécurité échoue | ❌ **Bloquer le build** |
| `2` | Impossible de se connecter / `SUPABASE_DB_URL` manquant | ❌ **Bloquer le build** |

### H.4 Compteurs vérifiés

Le script reporte chaque catégorie individuellement avant de décider :

- `no_rls` — tables `public.*` sans RLS activée
- `no_policy` — tables avec RLS mais aucune policy
- `role_leak` — policies non-SELECT exposées à `anon`/`public` sur tables sensibles
- `perm` — policies `USING true` sur tables sensibles
- `audit_writable` — policies `UPDATE`/`DELETE` sur `audit_log` ou `invoice_reminders`
- `definer_leak` — fonctions `SECURITY DEFINER` sans `search_path` figé
- `public_bucket` — buckets `kyc-documents`, `client-documents`, `expense-documents`, `deadline-documents` marqués `public = true`

### H.5 Intégration dans le cycle de déploiement

Insérer entre **Step 4 (Apply migrations)** et **Step 5 (Deploy edge functions)** :

```
4.  Apply migrations
4.5 Run verify-db          ← node scripts/verify-db.mjs
5.  Deploy edge functions
6.  Tag release            ← bloqué si étape 4.5 échoue
```

### H.6 Exemple de workflow GitHub Actions

```yaml
- name: Verify DB security baseline
  env:
    SUPABASE_DB_URL: ${{ secrets.SUPABASE_DB_URL }}
  run: node scripts/verify-db.mjs --json
```

### H.7 En cas d'échec

1. Lire les compteurs imprimés par le script pour identifier la catégorie en faute.
2. Cross-référencer avec les requêtes détaillées de §G.1 à §G.12 pour localiser la table/policy/fonction concernée.
3. Corriger via une nouvelle migration (jamais en éditant la précédente) **ou** rollback selon les règles de §F.
4. Re-tagger la release uniquement après que `verify-db.mjs` retourne exit `0`.

> ⚠️ Ne jamais bypasser ce job (`continue-on-error: true` interdit). Si le check est cassé pour une raison légitime, ouvrir une exception documentée dans `RELEASES.md` avant de merger.

---

## Annexe I — Rapport RLS / Policies automatisé

Après chaque migration, **`scripts/rls-report.mjs`** génère un rapport (Markdown + HTML) listant chaque table `public.*`, son état RLS, ses policies, et un statut classifié (✅ OK · ⚠️ Warning · ❌ Failure). Idéal pour archiver une preuve de conformité par release.

### I.1 Usage

```bash
node scripts/rls-report.mjs                  # md + html dans /mnt/documents (sinon ./reports)
node scripts/rls-report.mjs --format md      # Markdown seul
node scripts/rls-report.mjs --format html    # HTML seul
node scripts/rls-report.mjs --out ./out      # dossier de sortie custom
```

Prérequis : `SUPABASE_DB_URL` exporté, `psql` disponible.

### I.2 Contenu du rapport

1. **En-tête** — timestamp UTC, host DB, nombre de tables scannées
2. **Résumé** — compteurs ✅ / ⚠️ / ❌
3. **Overview** — tableau (Table · RLS · #Policies · Status)
4. **Policy details** — pour chaque table avec policies : nom, commande, rôles, expressions `USING` / `WITH CHECK` (tronquées à 60 car en MD, complètes en HTML)

### I.3 Règles de classification

| Status | Condition |
|--------|-----------|
| ❌ `RLS DISABLED` | `relrowsecurity = false` |
| ❌ `RLS on, no policy` | RLS activée mais aucune policy sur table sensible |
| ❌ `Anon write exposure` | Policy non-SELECT exposée à `anon`/`public` sur table sensible |
| ⚠️ `USING true policy` | Policy `USING true` sur table sensible (acceptable seulement pour `app_settings`, `contact_messages`) |
| ⚠️ `RLS on, no policy` | Cas idem mais sur table non listée comme sensible |
| ✅ `OK` | Aucun pattern à risque détecté |

La liste des tables sensibles (≈ 36 entrées) est codée en haut du script — la mettre à jour quand une nouvelle table métier est ajoutée.

### I.4 Intégration CI

Insérer **après** §H.5 (verify-db) pour produire l'artefact uploadable :

```
4.   Apply migrations
4.5  Run verify-db                  ← bloque si baseline cassée
4.6  Run rls-report                 ← génère artefact (jamais bloquant)
5.   Deploy edge functions
6.   Tag release  +  attach reports
```

Exemple GitHub Actions :

```yaml
- name: Generate RLS report
  if: always()
  env:
    SUPABASE_DB_URL: ${{ secrets.SUPABASE_DB_URL }}
  run: node scripts/rls-report.mjs --out reports

- name: Upload RLS report
  if: always()
  uses: actions/upload-artifact@v4
  with:
    name: rls-report-${{ github.sha }}
    path: reports/
```

### I.5 Archivage et conformité

- Conserver le `.html` de chaque release tagguée (utile pour audits ITAA / GDPR)
- Lier le rapport dans `RELEASES.md` (cf. Annexe D.3) à côté de la migration concernée
- En cas de différence inattendue entre deux rapports consécutifs, traiter comme une régression sécurité et déclencher §F (rollback ou migration corrective)

---

## Annexe J — Audit versionné des vérifications DB

`scripts/verification-audit.mjs` exécute chaque check de l'Annexe G individuellement, **capture les lignes fautives** (pas seulement un compteur), et persiste un artefact JSON + Markdown **lié au tag de release**. Cet artefact constitue la preuve auditable de l'état de sécurité au moment du déploiement.

### J.1 Différence avec §H (verify-db) et §I (rls-report)

| Script | Rôle | Sortie | Bloque le build ? |
|--------|------|--------|-------------------|
| `verify-db.mjs` (§H) | Gate go/no-go rapide | stdout + exit code | ✅ Oui |
| `rls-report.mjs` (§I) | Snapshot lisible global | MD + HTML | ❌ Non |
| `verification-audit.mjs` (§J) | **Preuve versionnée par release** | JSON + MD avec rows fautives | ✅ Oui |

### J.2 Usage

```bash
# Tag explicite
node scripts/verification-audit.mjs --tag v1.4.2

# Tag depuis l'env CI
RELEASE_TAG=v1.4.2 node scripts/verification-audit.mjs

# Fallback automatique : `git describe --tags --always --dirty`
node scripts/verification-audit.mjs

# Output custom
node scripts/verification-audit.mjs --tag v1.4.2 --out ./audits
```

### J.3 Format de l'artefact JSON

```json
{
  "schema_version": 1,
  "tag": "v1.4.2",
  "status": "PASS",
  "generated_at": "2026-04-29T14:32:11.482Z",
  "db_host": "db.fkkvnjsgiendzuwpimol.supabase.co",
  "git": { "sha": "...", "short_sha": "a1b2c3d", "branch": "main" },
  "summary": {
    "total_checks": 7,
    "total_failures": 0,
    "failing_check_ids": []
  },
  "checks": [
    {
      "id": "no_rls",
      "title": "Tables sans RLS",
      "severity": "fail",
      "sql": "SELECT ...",
      "passed": true,
      "error": null,
      "rows": []
    }
    // ... 1 entrée par check
  ]
}
```

### J.4 Checks capturés

| ID | Description | Données collectées en cas d'échec |
|----|-------------|------------------------------------|
| `no_rls` | Tables `public.*` sans RLS | Liste des `table_name` |
| `rls_no_policy` | RLS activée mais aucune policy | Liste des `table_name` |
| `anon_write_leak` | Policy non-SELECT pour `anon`/`public` sur table sensible | `tablename`, `policyname`, `cmd`, `roles` |
| `permissive_using_true` | Policy `USING true` sur table sensible | `tablename`, `policyname`, `cmd` |
| `audit_writable` | `audit_log` / `invoice_reminders` avec policy UPDATE/DELETE | `tablename`, `policyname`, `cmd` |
| `definer_search_path` | `SECURITY DEFINER` sans `search_path` figé | `function_name` |
| `public_buckets` | Buckets sensibles marqués `public=true` | `id` du bucket |

### J.5 Fichiers produits

À chaque exécution, dans `/mnt/documents/verification-audits/` (sandbox Lovable) ou `./audits/` (local) :

- `verification-<TAG>-<ISO>.json` — artefact complet
- `verification-<TAG>-<ISO>.md` — résumé humain (à coller dans `RELEASES.md`)
- `verification-latest.json` — copie du dernier audit (utile pour diff CI)

### J.6 Liaison avec le tag de release

Workflow recommandé :

```
4.   Apply migrations
4.5  verify-db                                    ← gate rapide (§H)
4.6  verification-audit --tag $NEW_TAG            ← artefact + gate détaillé
4.7  rls-report                                   ← snapshot global (§I)
5.   Deploy edge functions
6.   git tag $NEW_TAG  +  attach 4.6 + 4.7
7.   Add entry to RELEASES.md citant le .md de §J.6
```

### J.7 Exemple GitHub Actions

```yaml
- name: Verification audit
  env:
    SUPABASE_DB_URL: ${{ secrets.SUPABASE_DB_URL }}
    RELEASE_TAG: ${{ github.ref_name }}
  run: node scripts/verification-audit.mjs

- name: Upload verification artifact
  if: always()
  uses: actions/upload-artifact@v4
  with:
    name: verification-${{ github.ref_name }}
    path: |
      audits/verification-${{ github.ref_name }}-*.json
      audits/verification-${{ github.ref_name }}-*.md
    retention-days: 365
```

### J.8 Diff entre deux releases

Comme `verification-latest.json` est toujours à jour, il est trivial de comparer deux releases :

```bash
diff <(jq -S . audits/verification-v1.4.1-*.json) \
     <(jq -S . audits/verification-v1.4.2-*.json)
```

Toute apparition d'une ligne dans `checks[].rows` entre deux versions doit être traitée comme une régression sécurité (déclencher §F).

### J.9 Conservation

- **Rétention CI :** 365 jours minimum (audit ITAA)
- **Archive long terme :** copier les `.json` des releases majeures dans le bucket `audit-archive` (à créer si la conformité l'exige)
- **Liaison `RELEASES.md` :** chaque entrée de release **doit** citer le nom du fichier d'audit correspondant

---

## Annexe K — Index d'audits taggé par déploiement (`scripts/audit-index.mjs`)

Ce script consolide tous les artefacts produits par `scripts/verification-audit.mjs` (Annexe J) et les relie à l'entrée correspondante dans `RELEASES.md`.

### K.1 Ce que le script produit

Dans le dossier d'audits (`/mnt/documents/verification-audits` ou `./audits`) :

- **`audit-index.json`** — index machine groupé par tag (dernier run + historique).
- **`audit-index.md`** — table lisible : tag → statut → JSON + Markdown.

À la racine du repo :

- **`RELEASES.md`** — pour chaque tag détecté, insère ou met à jour un bloc encadré par `<!-- audit:start --> ... <!-- audit:end -->` contenant :
  - Statut (`✅ PASS` / `❌ FAIL`), `generated_at`, total checks, failures, `failing_check_ids`
  - Commit SHA + branche
  - Liens relatifs vers le `.json` et le `.md` de l'audit

Si une section `## <tag>` n'existe pas encore dans `RELEASES.md`, un stub est créé.

### K.2 Usage

```bash
# Après chaque exécution de verification-audit.mjs
node scripts/audit-index.mjs

# Dossier explicite + chemin RELEASES.md alternatif
node scripts/audit-index.mjs --dir ./audits --releases ./RELEASES.md

# Mettre à jour uniquement l'index (pas RELEASES.md)
node scripts/audit-index.mjs --no-releases
```

### K.3 Intégration au cycle de déploiement

Insérer **après** l'étape 4.7 (verification-audit) et **avant** la création du tag final :

```yaml
- name: Run verification audit
  env:
    SUPABASE_DB_URL: ${{ secrets.SUPABASE_DB_URL }}
    RELEASE_TAG: ${{ github.ref_name }}
  run: node scripts/verification-audit.mjs

- name: Update audit index + RELEASES.md
  run: node scripts/audit-index.mjs --dir ./audits

- name: Commit RELEASES.md update
  run: |
    git config user.name  "ci-bot"
    git config user.email "ci@nexusflow.local"
    git add RELEASES.md audits/audit-index.json audits/audit-index.md
    git commit -m "chore(release): link audit artifacts for ${{ github.ref_name }}" || echo "nothing to commit"
    git push
```

### K.4 Convention de nommage / idempotence

- Le bloc `<!-- audit:start --> ... <!-- audit:end -->` est **remplacé** à chaque run pour le tag courant — pas de duplication.
- Un seul bloc d'audit par section de release (toujours le **dernier** run du tag).
- L'historique complet reste consultable dans `audit-index.md` → section "Historical runs".

### K.5 Revue / preuve d'audit

Lors d'une revue ITAA / GDPR :
1. Ouvrir `RELEASES.md` → repérer le tag déployé.
2. Cliquer sur le lien JSON ou Markdown du bloc 🔒 Verification audit.
3. Croiser avec `audits/audit-index.json` pour voir tous les runs (re-run après hotfix, etc.).

---

## Annexe L — Sévérité configurable des checks (`verification-checks.config.json`)

Le fichier `scripts/verification-checks.config.json` classe chaque check de l'Annexe J comme **`critical`** ou **`warning`**. Cela permet de découpler la sévérité opérationnelle de la simple présence d'une anomalie.

### L.1 Règle CI

- **`critical` failure** → exit code `1` → **CI échoue**, déploiement bloqué.
- **`warning` failure** → exit code `0` → CI **passe**, l'anomalie est consignée dans l'artefact + le résumé console.
- **Default** : `critical` (fail-closed). Tout nouveau check inconnu fait échouer le build par défaut.

### L.2 Format du fichier

```json
{
  "default_severity": "critical",
  "checks": {
    "no_rls":               { "severity": "critical", "rationale": "..." },
    "definer_search_path":  { "severity": "warning",  "rationale": "..." }
  }
}
```

### L.3 Classement actuel

| Check | Sévérité | Justification |
|---|---|---|
| `no_rls` | 🔴 critical | Fuite trans-tenant immédiate |
| `rls_no_policy` | 🔴 critical | Lockout total ou accès complet selon FORCE |
| `anon_write_leak` | 🔴 critical | Brèche GDPR directe |
| `permissive_using_true` | 🔴 critical | Bypass d'isolation |
| `audit_writable` | 🔴 critical | Casse la non-répudiation ITAA |
| `public_buckets` | 🔴 critical | Exposition KYC / docs clients |
| `definer_search_path` | ⚠️ warning | Hardening, exploitable seulement via injection schema |

### L.4 Usage

```bash
# Mode standard : warnings n'échouent pas le build
node scripts/verification-audit.mjs --tag v1.4.2

# Mode strict : warnings traités comme critical (audit interne / pré-release majeure)
node scripts/verification-audit.mjs --tag v1.4.2 --strict

# Config alternative
node scripts/verification-audit.mjs --config ./ops/checks-prod.json
```

### L.5 Champs ajoutés au rapport JSON

```json
{
  "schema_version": 2,
  "severity_config": "scripts/verification-checks.config.json",
  "strict_mode": false,
  "summary": {
    "total_failures": 2,
    "critical_failures": 0,
    "warning_failures": 2,
    "critical_check_ids": [],
    "warning_check_ids": ["definer_search_path", "..."]
  },
  "checks": [{ "id": "no_rls", "severity": "critical", "passed": true, "rows": [] }]
}
```

### L.6 Reclasser un check

Modifier `scripts/verification-checks.config.json`, commit + PR avec justification dans la `rationale`. **Ne jamais reclasser silencieusement un check `critical` en `warning` sans review sécurité explicite.**

---

## Annexe M — Configurations de sévérité par environnement

Le script `verification-audit.mjs` charge automatiquement un fichier de config différent selon l'environnement de déploiement, ce qui permet d'appliquer des règles strictes en production tout en gardant un cycle de dev fluide.

### M.1 Fichiers fournis

| Fichier | Environnement | Profil |
|---|---|---|
| `scripts/verification-checks.dev.config.json` | `dev` | La plupart des checks en `warning`, sauf `anon_write_leak` et `public_buckets` (toujours critiques). |
| `scripts/verification-checks.staging.config.json` | `staging` | Identique à prod, sauf `definer_search_path` en `warning` (rollout progressif). |
| `scripts/verification-checks.prod.config.json` | `prod` | Tous les checks en `critical` (fail-closed strict). |
| `scripts/verification-checks.config.json` | _fallback_ | Profil par défaut utilisé si le fichier per-env est introuvable. |

### M.2 Résolution de l'environnement

Précédence (du plus prioritaire au moins prioritaire) :

1. `--env <dev|staging|prod>` en CLI
2. `DEPLOY_ENV=<...>` en variable d'environnement
3. `NODE_ENV=<...>` en variable d'environnement
4. **Inférence depuis le tag** (`--tag` ou `RELEASE_TAG`) :
   - `vX.Y.Z` → `prod`
   - tag contenant `rc`, `staging`, `stg`, `beta` → `staging`
   - tag contenant `dev`, `snapshot`, `dirty`, `untagged` → `dev`
   - tout autre tag propre → `prod`
5. À défaut → `dev`

Alias acceptés : `production`/`live` → `prod`, `preprod`/`stg` → `staging`, `development`/`local`/`test` → `dev`.

### M.3 Résolution du fichier de config

1. `--config <path>` en CLI (override absolu)
2. `VERIFICATION_CONFIG=<path>` en variable d'environnement
3. `scripts/verification-checks.<env>.config.json` (auto, basé sur M.2)
4. Fallback : `scripts/verification-checks.config.json`
5. Sinon : defaults fail-closed in-code

### M.4 Exemples

```bash
# Auto: tag v1.4.2 → prod profile
RELEASE_TAG=v1.4.2 SUPABASE_DB_URL=... node scripts/verification-audit.mjs

# Auto: tag v1.5.0-rc.1 → staging profile
RELEASE_TAG=v1.5.0-rc.1 SUPABASE_DB_URL=... node scripts/verification-audit.mjs

# Force dev profile sur la base locale
DEPLOY_ENV=dev SUPABASE_DB_URL=... node scripts/verification-audit.mjs

# Override complet du fichier
node scripts/verification-audit.mjs --config ./custom.json --tag hotfix-1
```

### M.5 Champs ajoutés au rapport

```json
{
  "tag": "v1.4.2",
  "environment": "prod",
  "severity_config": "scripts/verification-checks.prod.config.json",
  "strict_mode": false
}
```

Le markdown généré inclut désormais une ligne `**Environment:** \`<env>\`` permettant de tracer quel profil a été utilisé pour chaque artefact archivé.

---

## Annexe N — Seuils tolérés par check (`threshold`)

Certains checks peuvent tolérer un petit nombre de lignes "offending" sans faire échouer la CI — utile pendant un rollout d'un hardening, ou en dev quand un backlog connu est acceptable.

### N.1 Schéma

Chaque entrée dans `checks` peut désormais inclure un champ `threshold` (entier ≥ 0). Un champ global `default_threshold` peut être défini au niveau racine.

```json
{
  "default_severity": "critical",
  "default_threshold": 0,
  "checks": {
    "definer_search_path": { "severity": "warning", "threshold": 5, "rationale": "..." },
    "no_rls":              { "severity": "critical", "threshold": 0, "rationale": "..." }
  }
}
```

### N.2 Sémantique

- `threshold = 0` → comportement historique : toute ligne offending fait échouer le check.
- `threshold = N` → le check passe tant que `row_count <= N`. Au-delà, il échoue selon sa `severity`.
- `--strict` **force** `threshold = 0` pour tous les checks (et passe les warnings en critical).
- Si aucun `threshold` n'est défini → `default_threshold` du fichier → 0.

### N.3 Statuts visuels

| Icône | Signification |
|:---:|---|
| ✅ | 0 ligne offending |
| 🟡 | `1..threshold` lignes (toléré, check passé) |
| ⚠️ | dépassement avec severity = `warning` (build passe) |
| ❌ | dépassement avec severity = `critical` (build échoue) |

### N.4 Champs ajoutés au rapport

```json
{
  "checks": [
    {
      "id": "definer_search_path",
      "severity": "warning",
      "threshold": 5,
      "row_count": 3,
      "within_threshold": true,
      "passed": true
    }
  ]
}
```

### N.5 Recommandations

- Ne **jamais** définir `threshold > 0` sur `anon_write_leak`, `public_buckets`, `audit_writable` — ce sont des violations de sécurité ou de compliance non négociables.
- Utiliser un `threshold` non-nul **uniquement** pendant la durée d'un rollout, et le ramener à `0` une fois la migration terminée.
- Toujours documenter la valeur dans la `rationale` (raison + date de retour à 0 attendue).

## Annexe O — Per-check row limits

Each check entry in `scripts/verification-checks.*.config.json` accepts an optional `row_limit` (and `default_row_limit` at the root) that caps how many offending rows are fetched from the DB. Threshold semantics are preserved:

- The runner fetches `max(row_limit, threshold + 1) + 1` rows so it can always tell whether the threshold was exceeded and whether the result was truncated.
- When truncated, `row_count` in the JSON report becomes a lower bound and is rendered as `≥N` in the Markdown table; the check fails (the actual count is known to be greater than the threshold).
- `row_limit: 0` (or unset with no `default_row_limit`) means unlimited.
- `--strict` does not touch `row_limit` (it only forces `threshold = 0` and warning→critical). Set a small `row_limit` on noisy hardening checks (e.g. `definer_search_path`) to keep the audit fast on large schemas.

Each check object in the JSON report now includes `row_limit` and `truncated` fields.

## Annexe P — Versionnement du schéma JSON du rapport d'audit

Pour permettre aux clients (CI, dashboards, scripts d'analyse) de parser le rapport `verification-<TAG>-<ts>.json` de manière fiable à travers les évolutions du script, chaque rapport inclut désormais un bloc `schema` :

```json
{
  "schema": {
    "id": "https://nexusflow.app/schemas/verification-audit",
    "version": 3,
    "min_compatible_version": 2,
    "generator": "scripts/verification-audit.mjs",
    "docs": "DEPLOYMENT.md#annexe-n-thresholds--annexe-o-row-limits",
    "fields": { "checks[].threshold_decision.outcome": { "type": "string", "enum": ["clean","within_threshold","exceeded","exceeded_truncated","error"] } /* ... */ }
  },
  "schema_version": 3
}
```

### Règles de compatibilité

- **`schema.version`** : entier monotone. Incrémenté à chaque changement du shape.
- **`schema.min_compatible_version`** : version minimale qu'un parseur doit comprendre pour lire le document sans risque. Si `parser.supported < min_compatible_version` → refuser le document.
- **`schema_version`** (legacy) : alias plat conservé pour les parseurs v1/v2.

### Historique

| Version | Changements |
|--------:|-------------|
| 1 | Champs initiaux : `tag`, `status`, `checks[].{id, title, severity, passed, rows, error}` |
| 2 | Ajout `environment`, `severity_config`, `strict_mode`, `summary.{critical,warning}_*`, `checks[].{threshold, row_limit, row_count, within_threshold, truncated}` |
| 3 | Ajout du bloc `schema{...}` et de `checks[].threshold_decision{outcome, reason, row_count, threshold, row_limit, fetch_cap, fetched, truncated, severity, passed}` |

### Conseils aux clients

- Lire `schema.version` en premier ; si `> max_supported_by_client`, comparer à `min_compatible_version` avant de décider de parser ou non.
- Traiter `threshold_decision.outcome` comme une enum extensible : toute valeur inconnue doit être considérée comme un échec sauf si `passed === true`.
- Ne pas parser `threshold_decision.reason` (texte humain, format susceptible de changer entre versions mineures).
- Préférer `threshold_decision.passed` à la reconstruction de la décision côté client : la logique vit dans `verification-audit.mjs` et reste source de vérité.

## Annexe Q — Trend summary entre runs (`report.trend`)

À chaque exécution, `verification-audit.mjs` scanne le dossier de sortie pour les rapports JSON antérieurs (jusqu'à 5) et calcule un bloc `trend` dans le rapport :

```json
{
  "trend": {
    "baseline_tag": "v1.4.1",
    "baseline_generated_at": "2026-05-04T08:12:33.221Z",
    "runs_compared": 3,
    "summary": { "regressions": 1, "improvements": 0, "stable": 6, "new_checks": 0,
                 "regressed_check_ids": ["definer_search_path"], "improved_check_ids": [] },
    "checks": [
      {
        "id": "definer_search_path",
        "current":  { "outcome": "exceeded", "row_count": 7, "threshold": 5, "truncated": false },
        "baseline": { "outcome": "within_threshold", "row_count": 4, "threshold": 5, "tag": "v1.4.1", "generated_at": "..." },
        "delta":    { "kind": "regression", "row_count_delta": 3, "outcome_delta": 2, "prior_outcome": "within_threshold", "prior_row_count": 4 },
        "history":  [ { "tag": "v1.4.0", "outcome": "clean", "row_count": 0, "threshold": 5, "truncated": false }, /* ... */ ]
      }
    ]
  }
}
```

### Classification des deltas

L'`outcome` est rangé sur une échelle monotone : `clean (0) < within_threshold (1) < exceeded_truncated (2) < exceeded (3) < error (4)`.

| `delta.kind` | Condition |
|--------------|-----------|
| `regression`  | `outcome_delta > 0` OU (`outcome` inchangé non-clean ET `row_count` ↑) |
| `improvement` | `outcome_delta < 0` OU (`outcome` inchangé ET `row_count` ↓) |
| `stable`      | Aucune variation |
| `new`         | Check absent du rapport baseline |

### Markdown

Le `.md` inclut une section **"Trend vs previous run"** avec compteurs (🔺 regressions, 🟢 improvements, ➖ stable, 🆕 new) et un tableau par check montrant `prior_outcome → current_outcome` et `Δ rows`. Un `row_count_delta > 0` sur un check critique (même s'il reste `within_threshold`) doit être traité comme un signal de pré-régression.

### Conseils CI

- Faire échouer la CI dès que `trend.summary.regressions > 0` sur les checks `critical` est plus strict que `status === "FAIL"` (utile en pré-prod).
- Conserver les anciens rapports dans le même dossier de sortie pour que la trend reste calculable. Si vous purgez régulièrement, gardez au moins le dernier `verification-latest.json` et un rapport taggé.
- Le bloc `trend` est ajouté en `schema.version: 4` (rétrocompatible : `min_compatible_version: 2`, les anciens parseurs ignorent simplement le champ).
