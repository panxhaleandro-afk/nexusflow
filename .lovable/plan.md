

## Plan: Financial Intelligence Module (KPIs Dashboard + Expenses + AI Advisory)

This is a significant feature spanning 3 areas: Dashboard KPIs, Expenses management with document upload, and AI-powered financial advice.

### 1. Database: New `expenses` table

Create a new table to store expenses with document attachments:

```sql
CREATE TABLE public.expenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_by uuid NOT NULL,
  client_id uuid REFERENCES public.clients(id),
  category text NOT NULL DEFAULT 'general',
  description text,
  amount numeric NOT NULL DEFAULT 0,
  vat_amount numeric DEFAULT 0,
  expense_date date NOT NULL DEFAULT CURRENT_DATE,
  document_path text,
  document_name text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage own expenses" ON public.expenses
  FOR ALL TO authenticated
  USING (auth.uid() = created_by)
  WITH CHECK (auth.uid() = created_by);
```

Also create an `expense-documents` storage bucket for uploaded P&L documents.

### 2. Dashboard KPIs (Homepage)

Add a financial summary section at the top of `Dashboard.tsx` using existing invoice and time entry data:
- **Chiffre d'affaires (Revenue)**: Sum of paid invoices
- **Marge brute**: Revenue minus time costs
- **Taux de recouvrement**: Paid / Total invoiced ratio
- **Total dépenses**: Sum from new expenses table

Small sparkline-style cards with period comparison (vs previous month).

### 3. Expenses Tab in Invoices Page

Add a third tab "Dépenses" in the Invoices page (`Invoices.tsx`):
- Table listing all expenses (date, category, description, amount, document)
- Add expense dialog with fields: category (dropdown), description, amount, VAT, date, document upload
- Document upload to `expense-documents` bucket
- Category options: Loyer, Fournitures, Logiciels, Transport, Honoraires, Télécommunications, Assurances, Divers

### 4. Enhanced BillingAnalytics with Expenses

Update `BillingAnalytics.tsx` to integrate expenses:
- New "Résultat net" KPI (Revenue - Expenses)
- Expenses breakdown chart by category (pie chart)
- Revenue vs Expenses trend (area chart, 12 months)

### 5. AI Financial Advisor (Edge Function + UI)

**Edge function** `supabase/functions/financial-advisor/index.ts`:
- Receives aggregated financial data (revenue, expenses by category, margins, cash flow)
- Uses Lovable AI (gemini-3-flash-preview) to generate optimization advice
- Returns structured recommendations on: cash flow, profitability, expense reduction, tax optimization

**UI**: A card/section in the Analytics tab with a "Demander un conseil IA" button that shows streaming AI recommendations.

### 6. Files to Create/Modify

| File | Action |
|------|--------|
| Migration SQL | Create `expenses` table + bucket |
| `src/hooks/useExpenses.ts` | New: CRUD hook for expenses |
| `src/components/ExpensesTab.tsx` | New: Expenses list + add dialog |
| `src/components/FinancialAdvisor.tsx` | New: AI advice component |
| `supabase/functions/financial-advisor/index.ts` | New: Edge function for AI |
| `supabase/config.toml` | Add financial-advisor function |
| `src/pages/Dashboard.tsx` | Add financial KPIs section |
| `src/pages/Invoices.tsx` | Add "Dépenses" tab, pass expenses to analytics |
| `src/components/BillingAnalytics.tsx` | Integrate expense data + charts |

### Technical Notes
- LOVABLE_API_KEY is already configured for the AI edge function
- Expenses data feeds into both the Dashboard KPIs and the Analytics tab
- AI advice is generated on-demand (not automatic) to control costs
- The premium/paywall aspect will be noted in the UI but actual subscription gating can be added later with Stripe

