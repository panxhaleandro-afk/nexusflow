

# Plan: Formulaire de mode de paiement avant upgrade Pro

## Contexte
Actuellement, cliquer sur "Passer au Pro" active directement l'essai sans demander de mode de paiement. L'utilisateur souhaite qu'un formulaire de paiement soit présenté avant l'activation.

Note : Stripe n'est pas encore intégré (repoussé par l'utilisateur). Le formulaire collectera les informations de paiement de manière simulée pour préparer l'intégration future.

## Changements

### 1. Nouveau composant `PaymentMethodDialog`
Créer `src/components/PaymentMethodDialog.tsx` - une modale avec :
- Choix entre **Carte bancaire** et **Domiciliation bancaire (SEPA)**
- Pour carte : champs Numéro, Date d'expiration, CVC, Nom du titulaire
- Pour SEPA : champ IBAN + Nom du titulaire
- Bouton "Confirmer et démarrer l'essai gratuit"
- Mention rassurante : "Aucun prélèvement pendant les 14 jours d'essai"
- Validation basique des champs (format visuel, pas de vrai traitement)
- Animation framer-motion cohérente avec l'UpgradeModal existante

### 2. Modifier `UpgradeModal.tsx`
- Le bouton "Commencer l'essai gratuit" ouvre le `PaymentMethodDialog` au lieu de naviguer directement
- Après confirmation du paiement dans le dialog, lancer le confetti + activer le plan Pro + naviguer vers `/settings`

### 3. Modifier `SettingsPage.tsx`
- Le bouton "Passer au Pro" ouvre aussi le `PaymentMethodDialog` avant d'appeler `handleUpgrade`

### 4. Modifier `SelectPlan.tsx`
- Le bouton "Essai gratuit 14 jours" du plan Pro ouvre le `PaymentMethodDialog` avant de finaliser

## Points techniques
- Les données de paiement sont stockées temporairement en state (pas de persistance DB pour l'instant, en attendant Stripe)
- Le composant est conçu pour être facilement remplacé par Stripe Elements plus tard
- Toutes les entrées upgrade passent par ce formulaire : UpgradeModal, SettingsPage, SelectPlan

