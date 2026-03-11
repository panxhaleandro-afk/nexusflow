

# UX, contenu et référencement — Plan d'implémentation

## Constat

### Ce qui est OK
- Aucun lorem ipsum dans le code
- Toutes les pages publiques ont du contenu réel (Landing, About, Contact, Pricing, Privacy, Terms, Cookies)
- Cookie consent opt-in en place
- Open Graph + Twitter Cards configurés dans `index.html`
- `robots.txt` présent

### Lacunes identifiées

| Probleme | Impact |
|----------|--------|
| **Pas de `<title>` dynamique par page** — toutes les pages affichent le meme titre | SEO critique |
| **Pas de sitemap.xml** | SEO |
| **robots.txt** ne reference pas le sitemap | SEO |
| **Pricing** n'utilise pas `PublicNavbar`/`PublicFooter` (header/footer custom inline) | UX incohérent |
| **NotFound** texte en anglais, pas de navbar/footer | UX |
| **Aucun analytics** intégré (pas de GA4, pas de Matomo, pas d'événements) | Business critique |
| **Pas de meta description dynamique par page** | SEO |
| **LandingPage** a son propre header/footer inline au lieu de `PublicNavbar`/`PublicFooter` | Duplication |
| **Liens cassés potentiels** : LandingPage utilise `#features` / `#testimonials` comme anchor links internes, OK |

---

## Plan d'implémentation

### 1. Hook `usePageMeta` pour titres et meta descriptions dynamiques
Creer un hook `src/hooks/usePageMeta.ts` qui met a jour `document.title` et la meta description. L'utiliser dans chaque page publique :
- `/` : "NexusFlow — Gestion de cabinet comptable"
- `/about` : "A propos — NexusFlow"
- `/pricing` : "Tarifs — NexusFlow"
- `/contact` : "Contact — NexusFlow"
- `/privacy` : "Confidentialité — NexusFlow"
- `/terms` : "CGU — NexusFlow"
- `/cookies` : "Cookies — NexusFlow"
- `/login` : "Connexion — NexusFlow"
- `/signup` : "Inscription — NexusFlow"
- `/dashboard` : "Tableau de bord — NexusFlow"

### 2. Sitemap statique + robots.txt mis a jour
- Creer `public/sitemap.xml` avec les URLs publiques
- Ajouter `Sitemap: https://nexusflow.be/sitemap.xml` dans `robots.txt`
- Ajouter `Disallow: /dashboard`, `/admin`, `/settings` etc. pour les pages privées

### 3. Uniformiser Pricing et LandingPage
- **Pricing** : remplacer le header/footer inline par `PublicNavbar` + `PublicFooter`
- **LandingPage** : remplacer le header/footer inline par `PublicNavbar` + `PublicFooter`

### 4. Page NotFound en francais avec navbar
- Traduire en francais, ajouter `PublicNavbar` + `PublicFooter`

### 5. Analytics : cookie-aware tracking utility
- Creer `src/lib/analytics.ts` avec fonctions `trackPageView()` et `trackEvent(name, params)` 
- Conditionner le tracking au consentement cookies analytics (lecture du `localStorage` cookie_consent)
- Integrer `trackPageView` dans le hook `usePageMeta` (appel a chaque changement de page)
- Baliser les evenements cles : `signup`, `login`, `contact_form_sent`, `plan_selected`
- Preparer l'integration GA4 : injecter le script gtag.js uniquement si analytics consenti, avec un placeholder pour le GA4 measurement ID (a configurer par l'utilisateur)

### 6. Balises meta Open Graph par page
- Etendre `usePageMeta` pour mettre a jour `og:title` et `og:description` dynamiquement

---

## Fichiers impactes

| Fichier | Action |
|---------|--------|
| `src/hooks/usePageMeta.ts` | Nouveau |
| `src/lib/analytics.ts` | Nouveau |
| `public/sitemap.xml` | Nouveau |
| `public/robots.txt` | Modifié |
| `src/pages/Pricing.tsx` | Uniformiser navbar/footer |
| `src/pages/LandingPage.tsx` | Uniformiser navbar/footer |
| `src/pages/NotFound.tsx` | Traduire FR + navbar/footer |
| Toutes les pages publiques | Ajouter `usePageMeta(...)` |

