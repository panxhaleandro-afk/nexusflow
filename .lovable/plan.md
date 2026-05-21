## Objectif
Permettre d'attacher des documents (liasse fiscale, PV d'AGO, etc.) à chaque tâche dans la liste des tâches d'une échéance.

## Changements

### 1. Base de données
Ajouter une colonne `task_id uuid` (nullable) à la table `documents`, avec index, pour lier un document à une tâche précise. On garde `client_id` et `deadline_id` pour la rétro-compatibilité et la navigation existante.

### 2. Hook `useDocuments`
Ajouter une variante `useTaskDocuments(taskId)` qui liste les documents liés à une tâche, et adapter `useCreateDocument` pour accepter `task_id`.

### 3. Composant `TaskList.tsx`
Pour chaque tâche :
- Ajouter un bouton "trombone" (icône Paperclip) à côté de la corbeille
- Au clic : ouvrir un petit popover/dialog permettant
  - d'uploader un fichier dans le bucket `client-documents` (chemin: `{client_id}/tasks/{task_id}/{filename}`)
  - de saisir un type (liasse fiscale, PV AGO, autre…) et des notes optionnelles
  - de lister les documents déjà attachés à la tâche avec téléchargement et suppression
- Badge avec le compteur de documents si > 0

### 4. Aucune modif sur DocumentsTab existant
Les documents attachés à une tâche apparaîtront aussi dans l'onglet Documents du client (puisque `client_id` est rempli), ce qui garde une vue centralisée.

## Détails techniques
- Migration SQL : `ALTER TABLE documents ADD COLUMN task_id uuid; CREATE INDEX idx_documents_task_id ON documents(task_id);`
- RLS inchangée (déjà basée sur `created_by`)
- Upload via `supabase.storage.from("client-documents").upload(...)` comme dans `DocumentsTab`
- Réutiliser un mini-composant `TaskDocumentsPopover` dans `src/components/` pour garder `TaskList` lisible
