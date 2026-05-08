## Plan: éditer un time entry

Ajouter la possibilité de modifier une saisie de temps existante depuis la page Time Tracking.

### Changements

1. **`src/pages/TimeTracking.tsx`** — généraliser `ManualEntryDialog` pour gérer création **et** édition :
   - Nouvelle prop optionnelle `entry?: TimeEntry`. Si fournie, le dialog pré-remplit tous les champs (date, heures/minutes, client, mandat, description, billable, taux horaire) et appelle `useUpdateTimeEntry` au submit ; sinon comportement actuel (`useCreateTimeEntry`).
   - Titre dynamique « Log Time » / « Modifier la saisie ».
   - Reset des champs quand `entry` ou `open` change.

2. **Bouton « Modifier » dans le tableau** (à côté de la corbeille) :
   - Icône crayon (`Pencil` de lucide-react), `variant="ghost"`, `size="icon"`.
   - Ouvre le dialog d'édition avec l'entry sélectionné via un nouveau state `editingEntry`.
   - Désactivé / masqué si `entry.invoiced` (cohérent avec la logique métier — on ne modifie pas une saisie déjà facturée). Sinon le badge « Invoiced » reste cliquable pour annuler le statut puis éditer.

3. **Réutilisation du hook existant** `useUpdateTimeEntry` déjà présent dans `src/hooks/useTimeEntries.ts` — aucun changement backend ou DB requis.

### Détails techniques

- Un seul composant dialog réutilisé pour create/edit afin d'éviter la duplication.
- Toast de succès « Saisie mise à jour » / erreur en cas d'échec.
- Pas de migration, pas de RLS à modifier (la policy `Users can manage own time entries` couvre déjà UPDATE).
