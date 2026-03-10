

## Plan: Enforce Freemium Restrictions

Based on the subscription model (Freemium: 2 clients max, 100MB storage, no analytics/expenses, basic invoicing), here are the restrictions to implement:

### 1. Invoices Page — Hide Analytics & Expenses tabs for Freemium
- In `src/pages/Invoices.tsx`, wrap the "Dépenses" and "Analyse" tabs with a conditional check using `useSubscription`
- Freemium users see only the "Factures" tab; the other two tabs show a lock icon or are hidden
- Alternatively, keep tabs visible but show `FeatureGate` content inside `TabsContent` for expenses and analytics

### 2. Dashboard — Hide Financial KPIs for Freemium
- In `src/pages/Dashboard.tsx`, wrap the financial KPIs section (Chiffre d'affaires, Dépenses, Résultat net, Recouvrement) with an `isFreemium` check
- Hide or show a locked placeholder for the `DeadlineCharts` component as well (charts = Pro feature)

### 3. Client Limit — Max 2 clients in Freemium
- In `src/pages/Clients.tsx` (or `ClientNew.tsx`), check client count before allowing creation
- If `isFreemium && clients.length >= 2`, disable the "Add client" button and show upgrade message
- Also guard the Dashboard "Add client" button

### 4. Sidebar — Already partially done
- Deadlines already locked for freemium — no changes needed there

### Files to modify:
- **`src/pages/Invoices.tsx`** — Gate expenses/analytics tabs behind Pro
- **`src/pages/Dashboard.tsx`** — Hide financial KPIs and charts for freemium
- **`src/pages/Clients.tsx`** — Enforce 2-client limit
- **`src/pages/ClientNew.tsx`** — Redirect if at client limit

