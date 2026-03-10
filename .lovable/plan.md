

# Plan: 3 Subscription Tiers with Stripe

## Proposed Tiers

Based on the features already built in NexusFlow, here are the 3 tiers I suggest:

| | **Free** | **Pro** (€29/mois) | **Enterprise** (€79/mois) |
|---|---|---|---|
| Clients | Max 5 | Illimité | Illimité |
| Facturation | 3 factures/mois | Illimitée | Illimitée |
| Time tracking | Basique | Complet | Complet |
| Deadlines | Basique | Complet avec rappels | Complet avec rappels |
| Export PDF/UBL | PDF uniquement | PDF + UBL e-invoicing | PDF + UBL + Peppol |
| Notes de crédit | Non | Oui | Oui |
| Dépenses | Non | Oui | Oui |
| Rappels factures auto | Non | Niveau 1 | Niveaux 1 + 2 |
| Compliance (AML/KYC/GDPR) | Non | Basique | Complet |
| Conseiller financier IA | Non | Non | Oui |
| Billing Analytics | Non | Oui | Oui |
| Export Intervat | Non | Non | Oui |
| Admin multi-users | Non | Non | Oui |

## Implementation Steps

### 1. Enable Stripe
Use the Stripe integration tool to set up products and prices.

### 2. Database: `subscriptions` table
Store the user's active subscription tier with fields: `user_id`, `stripe_customer_id`, `stripe_subscription_id`, `plan` (free/pro/enterprise), `status`, `current_period_end`.

### 3. Stripe Webhook Edge Function
Handle `checkout.session.completed`, `customer.subscription.updated`, `customer.subscription.deleted` to sync subscription state to the database.

### 4. Checkout Edge Function
Create checkout sessions server-side with the user's ID as metadata.

### 5. `useSubscription` hook
Fetch the current user's plan from the `subscriptions` table. Provide helper like `canAccess(feature)` based on tier limits.

### 6. Feature Gating in UI
- Wrap premium features with plan checks (show upgrade prompt or lock icon)
- Add limits enforcement (client count, invoice count per month)
- Gate specific components: CreditNoteDialog, ExpensesTab, FinancialAdvisor, IntervatExportDialog, BillingAnalytics, ComplianceTab

### 7. Pricing Page
New `/pricing` route with the 3 tiers, feature comparison, and CTA buttons that trigger Stripe checkout.

### 8. Billing Settings
Add a "Subscription" section in Settings showing current plan, next billing date, and a "Manage subscription" link to the Stripe Customer Portal.

### 9. Update Signup Flow
After signup, default users to the Free tier (insert row in `subscriptions` with `plan = 'free'`).

