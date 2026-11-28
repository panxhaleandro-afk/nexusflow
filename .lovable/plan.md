# Flux de travail simplifié : documents, menu et statuts des échéances

## 1. Nouvelle page « Documents » sous Clients
- Le menu Clients devient un groupe dépliable : « Liste des clients » et « Documents ».
- Page Documents :
  - Zone de dépôt (glisser-déposer, plusieurs fichiers PDF / XML / images).
  - Chaque fichier est lu automatiquement (IA pour PDF/images, lecture directe pour XML Intervat) : type détecté (accusé TVA, VA, liasse fiscale, PV d'AGO, pièce KYC, facture…), n° TVA/BCE, nom, période.
  - Proposition : « Ajouter à **Client X** » (rapprochement par n° TVA/BCE puis nom), avec possibilité de changer de client, de type, et de lier à une échéance/tâche ouverte du client.
  - Un clic « Valider » classe le document dans le dossier du client ; pour un fichier TVA/VA, le flux existant (e-mail + QR) est proposé.
  - En dessous : « Documents récents » (30 derniers, tous clients) avec filtre client/type, ouvrir, réattribuer.
  - Documents non attribués restent dans une file « À classer ».

## 2. Menu : Factures et Clôture sous Suivi du temps
- « Time Tracking » devient un groupe : « Prestations », « Factures », « Clôture mensuelle ».
- Les adresses actuelles restent valides ; le groupe reste ouvert quand on est sur l'une des pages.

## 3. Statuts des échéances simplifiés (5 au lieu de 9)
| Statut | Couleur |
|---|---|
| Pas commencé | Blanc |
| En cours | Jaune |
| Documents reçus | Bleu |
| Fait | Vert |
| Envoyé au client | Vert foncé + cadenas (verrouillé) |

- Conversion des existantes : en attente/en retard → Pas commencé ; en cours/docs demandés/préparé/en révision → En cours ; docs reçus → Documents reçus ; terminé → Fait ; déposé → Envoyé au client. Le « retard » devient un badge rouge calculé sur la date, plus un statut.
- Navigation facile : à la place du menu déroulant, une barre de 5 pastilles colorées cliquables sur chaque échéance, plus boutons « ← / → » pour passer à l'étape précédente/suivante. Carte/ligne colorée selon le statut. Option vue tableau (colonnes par statut, glisser-déposer).
- « Envoyé au client » verrouille l'échéance (pas de modification) ; bouton « Débloquer » avec confirmation la remet à « Fait ».

## 4. Documents dans la tâche même
- Dans la fiche échéance/tâche : zone de dépôt directe et liste des pièces (la base de pièces par tâche existe déjà via le trombone ; elle sera affichée en ligne dans la tâche, plus seulement en popover).
- Déposer un document passe automatiquement la tâche à « Documents reçus » si elle était « Pas commencé » ou « En cours » (proposé, annulable).

## Détails techniques
- Migration : nouvel enum `deadline_status_v2` impossible sans casse → on ajoute les valeurs `not_started`, `sent_to_client` à l'enum existant, colonne `locked_at`, backfill des anciennes valeurs, trigger refusant les UPDATE quand `status = 'sent_to_client'` sauf passage vers `completed` (déblocage). Anciennes valeurs conservées dans l'enum mais plus proposées. `overdue` calculé côté UI.
- Mise à jour de `Deadlines.tsx`, `ClientDetail.tsx`, `DeadlineCharts.tsx`, crons (AGO) et fonctions qui écrivent `pending`/`overdue`.
- `documents.client_id` devient nullable pour la file « À classer » ; ajout `status` (`unassigned`/`filed`) et `ai_suggestion jsonb`.
- Nouvelle fonction backend `classify-document` (Gemini 3 Flash via AI Gateway, XML parsé avec `_shared/vatXml.ts`).
- Sidebar : groupes repliables `SidebarGroup` avec état ouvert selon la route.
- Tests : mapping ancien→nouveau statut, règle de verrouillage, rapprochement client par TVA/BCE.
