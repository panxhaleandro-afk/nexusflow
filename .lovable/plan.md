

# Conformité légale Belgique / RGPD — Plan d'implémentation

## Constat actuel

L'app n'a **aucune** page légale (politique de confidentialité, CGU, politique cookies) ni bannière de consentement cookies. Le footer ne contient aucun lien légal. Il faut combler ces lacunes pour être conforme au RGPD et à la législation belge.

## Ce qui sera créé

### 1. Trois pages légales statiques

- **`/privacy`** — Politique de confidentialité (identité du responsable, données collectées, bases légales, sous-traitants, durées de conservation, droits des personnes, contact DPO)
- **`/terms`** — Conditions Générales d'Utilisation / CGV (objet du service, abonnement, responsabilité, résiliation, droit applicable — tribunaux belges)
- **`/cookies`** — Politique Cookies (cookies essentiels vs analytiques, durées, gestion des préférences)

Chaque page utilise `PublicNavbar` + `PublicFooter` pour la cohérence visuelle.

### 2. Bannière cookies opt-in

- Composant `CookieConsent` affiché en bas de page tant que l'utilisateur n'a pas fait de choix
- **Aucun cookie non essentiel** avant consentement explicite
- Trois boutons : "Accepter tout", "Refuser", "Gérer les préférences"
- Centre de préférences (modal) avec toggles par catégorie (Essentiels — toujours activé, Analytiques, Marketing)
- Consentement stocké en `localStorage` (pas de cookie tiers pour stocker le consentement)
- Lien vers `/cookies` dans la bannière

### 3. Mise à jour du footer et des routes

- Ajouter liens "Confidentialité", "CGU", "Cookies" dans `PublicFooter`
- Ajouter les 3 routes dans `App.tsx`
- Monter `CookieConsent` au niveau de `App.tsx` (visible sur toutes les pages)

### 4. Lien CGU dans le formulaire d'inscription

- Ajouter une checkbox "J'accepte les CGU et la politique de confidentialité" sur `Signup.tsx` (obligatoire)

## Fichiers impactés

| Fichier | Action |
|---------|--------|
| `src/pages/PrivacyPage.tsx` | Nouveau |
| `src/pages/TermsPage.tsx` | Nouveau |
| `src/pages/CookiesPage.tsx` | Nouveau |
| `src/components/CookieConsent.tsx` | Nouveau |
| `src/App.tsx` | Ajout 3 routes + CookieConsent |
| `src/components/PublicFooter.tsx` | Ajout liens légaux |
| `src/pages/Signup.tsx` | Checkbox CGU obligatoire |

## Contenu des pages légales

Les textes seront rédigés en français, adaptés au contexte belge (référence au RGPD, Code de droit économique belge, tribunaux de Bruxelles), et mentionneront :
- Responsable : NexusFlow, Avenue Louise 65, 1050 Bruxelles
- Hébergement : infrastructure cloud européenne
- Sous-traitants : hébergement cloud, services d'authentification, stockage de fichiers
- Contact : info@nexusflow.be

