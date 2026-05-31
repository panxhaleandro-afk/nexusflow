
## Objectif

Permettre de télécharger un PDF récapitulatif des prestations affichées dans l'onglet **Time Tracking**, à joindre éventuellement à une facture.

## Comportement

- Nouveau bouton **"Exporter PDF"** dans l'en-tête de la page Time Tracking, à côté de "Log Time".
- Le PDF reflète exactement la liste actuellement affichée — il respecte les filtres actifs (période week/month/all/custom, client, type de mandat, statut, recherche texte).
- Si un seul client est sélectionné dans le filtre, le PDF est intitulé au nom de ce client. Sinon, un PDF global groupé par client.
- Désactivé (avec tooltip) si la liste filtrée est vide.

## Contenu du PDF

- En-tête avec logo + infos société (réutilisation des données `useCompanyProfile`, comme la facture).
- Titre : « Relevé de prestations » + période couverte.
- Pour chaque client (groupé) :
  - Nom du client
  - Tableau : Date · Description · Mandat · Durée · Taux horaire · Montant · Statut (facturé/non)
  - Sous-total heures + montant facturable
- Total général en bas (heures + €).
- Pied de page identique aux autres documents (mentions société).

## Détails techniques

- Nouveau fichier `src/lib/generateTimesheetPdf.ts` basé sur le même style que `src/lib/generateInvoicePdf.ts` (jsPDF + autoTable, mêmes helpers de couleurs, même header/footer accent).
- Signature : `generateTimesheetPdf(entries, seller, { periodLabel, clientFilterName })`.
- Bouton ajouté dans `src/pages/TimeTracking.tsx` ; handler async qui :
  1. Récupère `companyProfile` (déjà disponible via hook),
  2. Construit le `periodLabel` depuis `viewRange`/`customFrom`/`customTo`,
  3. Appelle `generateTimesheetPdf(entries, profile, …)` qui déclenche le téléchargement.
- Aucune migration DB, aucun changement backend.

## Fichiers

- **Nouveau** : `src/lib/generateTimesheetPdf.ts`
- **Modifié** : `src/pages/TimeTracking.tsx` (bouton + handler)
