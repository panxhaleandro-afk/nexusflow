

# Audit technique et sécurité — Plan de durcissement pré-production

## Etat des lieux

### Ce qui est déjà en place
- **SSL/TLS** : HTTPS forcé via Lovable Cloud (automatique)
- **Authentification** : email/password + TOTP MFA, session persistée, refresh auto
- **Contrôle d'accès** : RLS sur toutes les tables, RBAC (admin/moderator/user) via `has_role()` SECURITY DEFINER
- **Protection injection SQL** : Supabase SDK paramétrisé (pas de requêtes SQL brutes côté client)
- **Timeout d'inactivité** : 30 min avec modal d'avertissement + déconnexion auto
- **Audit log** : toutes les mutations critiques tracées via `useAuditedMutation`
- **CORS** : configuré sur les Edge Functions
- **Route protégée admin** : vérification du rôle côté serveur (`has_role`) + côté client

### Lacunes identifiées

| Domaine | Problème | Risque |
|---------|----------|--------|
| **XSS** | `dangerouslySetInnerHTML` dans `chart.tsx` (données internes, risque faible) | Bas |
| **CSRF** | Pas de protection explicite (atténué par auth Bearer token, pas de cookies session) | Bas |
| **Rate limiting** | Aucun rate limiting côté client sur login/signup/contact forms | Moyen |
| **Validation input** | Pas de validation Zod systématique sur les formulaires (login, contact, client) | Moyen |
| **Accessibilité** | Aucun attribut `aria-*` dans les pages custom, pas de `sr-only` labels | Moyen |
| **Responsivité** | Sidebar responsive via `useIsMobile`, mais pas de tests tablette systématiques | Bas |
| **Monitoring** | Pas de error boundary React, pas de tracking d'erreurs applicatives | Moyen |
| **CSP** | Pas de Content-Security-Policy header | Moyen |
| **Admin route** | Check côté client uniquement (`role !== "admin"`) — le RLS protège les données mais la page est accessible | Bas |

---

## Plan d'implémentation

### 1. Error Boundary React global
Ajouter un composant `ErrorBoundary` wrappant `<App />` dans `main.tsx` pour capturer les crashs et afficher un fallback propre au lieu d'un écran blanc.

### 2. Rate limiting sur les formulaires sensibles
Ajouter un debounce/cooldown côté client sur :
- Login (max 1 tentative / 2s)
- Signup (idem)
- Contact form (max 1 envoi / 10s)
- Forgot password (max 1 / 10s)

### 3. Validation Zod sur les formulaires critiques
Ajouter des schémas Zod pour :
- Login (`email`, `password` — format, longueur)
- Signup (idem + `full_name`)
- Contact form (`name`, `email`, `message` — max lengths)
- Client creation (VAT format, email, etc.)

### 4. Security headers via index.html
Ajouter des meta tags de sécurité :
- `<meta http-equiv="X-Content-Type-Options" content="nosniff">`
- `<meta http-equiv="X-Frame-Options" content="DENY">`
- Referrer-Policy meta tag

### 5. Accessibilité de base (WCAG 2.1 AA)
- Ajouter `aria-label` sur les boutons icon-only (sidebar, notification bell, etc.)
- Ajouter `aria-live="polite"` sur les zones de toast/notification
- Vérifier le contraste des couleurs accent/muted
- Ajouter `<main>`, `<nav>`, `<header>` landmarks dans `AppLayout`
- Labels `htmlFor` sur tous les inputs de formulaires

### 6. Admin route guard renforcé
Wrapper `/admin` dans un composant `AdminRoute` qui vérifie le rôle côté hook avant le rendu (déjà fait côté données via RLS, mais meilleure UX).

### 7. Monitoring applicatif
- Error boundary avec logging vers `audit_log` (erreurs JS critiques)
- `window.addEventListener("unhandledrejection")` pour capter les promesses non gérées

---

## Ce qui est déjà couvert par Lovable Cloud (aucune action requise)
- **SSL/TLS** : HTTPS automatique, certificats gérés
- **Sauvegardes BDD** : backups automatiques
- **Infrastructure serveur** : durci par défaut
- **Protection injection SQL** : SDK paramétrisé
- **CSRF** : Bearer token (pas de cookies de session vulnérables)
- **Staging/Prod** : environnements Test et Live séparés natifs

---

## Fichiers impactés
- `src/main.tsx` — Error boundary
- `index.html` — Security meta tags
- `src/pages/Login.tsx`, `Signup.tsx`, `ForgotPassword.tsx`, `ContactPage.tsx` — Rate limit + Zod
- `src/components/AppLayout.tsx` — Landmarks ARIA
- `src/components/AppSidebar.tsx` — `aria-label` sur boutons
- `src/components/NotificationCenter.tsx` — `aria-live`
- `src/App.tsx` — AdminRoute wrapper
- Nouveau fichier `src/components/ErrorBoundary.tsx`

