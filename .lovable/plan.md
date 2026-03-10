

## Plan: Bouton "Limite atteinte" → raccourci upgrade

**Fichier** : `src/pages/Clients.tsx`

Quand `atClientLimit` est vrai, le bouton naviguera vers `/settings` au lieu d'être simplement désactivé. Retirer `disabled` et ajouter `onClick={() => navigate("/settings")}` pour rediriger vers la page d'abonnement.

