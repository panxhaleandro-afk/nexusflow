

## Plan : Rendre l'application facilement visible comme un site web

### Problème identifié

Le fichier `src/App.css` applique des styles restrictifs sur `#root` :
- `max-width: 1280px` — coupe la largeur
- `padding: 2rem` — ajoute un padding inutile
- `text-align: center` — centre tout le texte

Ces styles héritent du template Vite par défaut et cassent la mise en page pleine largeur de l'application.

### Changements prévus

1. **Nettoyer `src/App.css`** — Supprimer toutes les règles obsolètes du template Vite (`#root`, `.logo`, `.card`, `.read-the-docs`, keyframes) qui interfèrent avec le layout.

2. **Améliorer les meta tags SEO dans `index.html`** — Ajouter les meta tags Open Graph et Twitter avec les bonnes informations pour un meilleur partage sur les réseaux sociaux et une meilleure indexation.

3. **Ajouter un footer sur les pages publiques (Login, Signup)** — Pour que les pages d'authentification aient aussi un aspect "site web" professionnel avec un lien retour vers l'accueil.

4. **S'assurer que la page 404 redirige vers la landing page** — Le lien existe déjà, c'est bon.

### Résultat

L'application s'affichera en pleine largeur sans padding parasite, avec un rendu professionnel de site web sur toutes les pages publiques.

