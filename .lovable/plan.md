

L'utilisateur demande à ce que son compte `lpanxha@gmail.com` ait toujours un accès complet (full access) à toutes les fonctionnalités, sans restriction liée au plan d'abonnement (Freemium/Pro/Enterprise).

## Analyse

Actuellement, l'accès aux fonctionnalités est contrôlé par `useSubscription` qui lit la table `subscriptions`. Le plan détermine ce qui est verrouillé via `FeatureGate`, `AppSidebar` (icône Pro), etc.

Pour donner un accès permanent à `lpanxha@gmail.com`, deux approches possibles :

1. **Mettre à jour la souscription en base** : passer son plan à `enterprise` directement via une migration SQL ciblée par user_id.
2. **Bypass au niveau du hook `useSubscription`** : détecter l'email et forcer `plan = 'enterprise'`, `isPro = true`.

L'approche **#1 (DB)** est plus propre et plus sûre (pas de hardcode email côté client, pas de contournement visible). L'approche **#2** garantit que même si la souscription change, le compte reste débloqué.

Je propose de combiner :
- Mise à jour SQL immédiate du plan à `enterprise` pour ce compte.
- Petit garde-fou dans `useSubscription` : si l'email correspond à `lpanxha@gmail.com`, retourner toujours `plan = 'enterprise'`, `isPro = true`, `isFreemium = false`. Cela protège contre tout retour accidentel à freemium.

## Plan d'implémentation

### 1. Migration SQL
Mettre à jour la souscription du compte cible :
```sql
UPDATE public.subscriptions
SET plan = 'enterprise', trial_ends_at = NULL
WHERE user_id = (SELECT id FROM auth.users WHERE email = 'lpanxha@gmail.com');
```

### 2. Modifier `src/hooks/useSubscription.ts`
Ajouter un override email-based :
- Importer `useAuth` pour récupérer l'email courant.
- Si `user.email === 'lpanxha@gmail.com'`, retourner systématiquement :
  - `plan: 'enterprise'`
  - `isPro: true`
  - `isFreemium: false`
  - `isTrialing: false`

Aucun autre fichier ne doit être touché — `FeatureGate`, `AppSidebar`, `SettingsPage` consomment tous `useSubscription` et hériteront automatiquement de l'accès complet.

## Résumé

| Élément | Action |
|---------|--------|
| `subscriptions` (DB) | UPDATE plan='enterprise' pour lpanxha@gmail.com |
| `useSubscription.ts` | Override : email cible → toujours enterprise/Pro |
| Autres fichiers | Aucun changement nécessaire |

Le compte `lpanxha@gmail.com` aura accès à 100% des fonctionnalités (Deadlines, Time Tracking, Compliance, etc.) de manière permanente.

