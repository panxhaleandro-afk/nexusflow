

## Plan: Bannière d'essai Pro sur le Dashboard

**Modification unique** dans `src/pages/Dashboard.tsx` :

Ajouter une bannière `Alert` entre le titre et les KPI cards, visible uniquement quand `isTrialing` est `true`. Elle affichera :
- Icône étoile/sparkles
- Texte : "Vous êtes en période d'essai Pro — il vous reste X jours"
- Bouton "Gérer l'abonnement" → `/settings`
- Style : `border-primary/30 bg-primary/5` pour la distinguer visuellement

Imports à ajouter : `Alert, AlertDescription` depuis `ui/alert`, `Sparkles` depuis `lucide-react`.

Données déjà disponibles via `useSubscription()` : `isTrialing` et `trialDaysLeft`.

**Fichier modifié** : `src/pages/Dashboard.tsx` uniquement.

