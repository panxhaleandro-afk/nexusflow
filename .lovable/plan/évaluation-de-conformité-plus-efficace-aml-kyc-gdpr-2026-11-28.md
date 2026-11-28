# Évaluation de conformité plus efficace (AML / KYC / GDPR)

## Constat actuel
La page Conformité liste des échéances (réévaluation AML, fin de rétention, expiration KYC, demandes GDPR), mais l'évaluation elle-même se fait à la main, client par client, sans méthode guidée. Le niveau de risque est saisi librement et la date de prochaine revue n'est pas calculée. La page ne montre aussi que vos propres clients : un associé ne voit pas ceux de ses collaborateurs.

## Procédure proposée : « évaluer en 3 minutes par client »

```text
1. File d'attente  ->  2. Questionnaire guidé  ->  3. Score + prochaine revue auto  ->  4. Pièces / validation associé  ->  5. Registre exportable
```

1. **File d'attente « À évaluer »** en haut de la page Conformité : clients sans évaluation, revue échue ou dans les 30 jours, KYC expiré, PEP/UBO manquant. Tri par urgence, bouton « Évaluer » sur chaque ligne.
2. **Questionnaire guidé** (une fenêtre, ~10 questions oui/non) basé sur la loi belge du 18/09/2017 : identification et UBO vérifiés, PEP, pays à risque, secteur sensible (NACE), cash important, structure complexe, relation à distance, origine des fonds, comportement inhabituel. Les réponses déjà connues (NACE, pays, PEP, UBO) sont préremplies depuis la fiche client.
3. **Score de risque automatique** (faible / moyen / élevé) et **prochaine revue calculée** : élevé = 1 an, moyen = 3 ans, faible = 5 ans (délais modifiables dans les Réglages). Vigilance renforcée exigée si élevé.
4. **Pièces justificatives et validation** : liste des documents requis selon le risque (pièce d'identité, registre UBO, preuve d'adresse, origine des fonds), téléversement direct, puis validation par l'associé/admin pour les risques élevés.
5. **Évaluation en lot** : sélectionner plusieurs clients faible risque sans changement et les reconduire en un clic (avec trace).
6. **Rappels** : alerte dans les notifications 30 jours avant chaque revue ou expiration KYC.
7. **Registre de conformité** : export PDF/CSV de toutes les évaluations (date, évaluateur, score, réponses, pièces) pour un contrôle ITAA / CTIF.
8. **Vue cabinet** : l'associé (admin) voit les dossiers de tous ses collaborateurs, avec colonne « responsable ».
9. **GDPR** : délai légal de 30 jours calculé automatiquement à la réception d'une demande, et alerte de fin de rétention (7 ans après la fin de mission) avec action « anonymiser / archiver ».

## Détails techniques
- Nouvelle table `compliance_assessments` (client_id, assessed_by, answers jsonb, score, risk_level, next_review_date, approved_by, approved_at, created_by) avec RLS calquée sur l'accès cabinet (`firm_managed_user_ids()`), GRANT authenticated.
- Après chaque évaluation, mise à jour de `client_compliance.aml_risk` et `next_review_date`.
- Règles de score et délais de revue dans `src/lib/compliance/riskScore.ts`, avec tests Vitest (un test par seuil et par délai).
- Délais configurables dans `user_preferences` (ou réglages cabinet).
- Requêtes de `Compliance.tsx` : retirer le filtre `created_by = moi` et s'appuyer sur la RLS cabinet.
- Délai GDPR = request_date + 30 jours si `completion_date` vide.
- Export registre réutilisant le style des PDFs existants (jsPDF).

## Idées optionnelles
- Contrôle automatique des listes de sanctions UE/ONU.
- Lien direct vers le registre UBO du SPF Finances depuis la fiche client.
