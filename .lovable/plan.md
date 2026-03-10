

# Ralentir le shimmer du badge Pro à 3 secondes

Changement minimal dans un seul fichier.

## Modification

**`src/components/AppSidebar.tsx` (ligne 71)** : Changer la durée de l'animation de `2s` à `3s` dans la classe Tailwind du badge Pro.

```
before:animate-[shimmer_2s_ease-in-out_infinite]
→
before:animate-[shimmer_3s_ease-in-out_infinite]
```

