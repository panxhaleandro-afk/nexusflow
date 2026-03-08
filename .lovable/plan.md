

## Add Belgian VAT Declaration Frequency & Auto-Generate Tax Deadlines

### What this does
1. Add a **VAT declaration frequency** field (monthly/quarterly) to each client
2. Add a **"Generate Belgian deadlines"** action that auto-creates the correct VAT return deadlines based on frequency
3. Auto-generate **tax filing deadlines** (personal income tax for physical persons, corporate tax for businesses) based on Belgian fiscal calendar

### Belgian Tax Calendar Reference
- **Monthly VAT**: due by the 20th of the following month (12 deadlines/year)
- **Quarterly VAT**: due by the 20th of the month following the quarter end (Apr 20, Jul 20, Oct 20, Jan 20) — 4 deadlines/year
- **Personal income tax (IPP)**: typically due by June 30 (Tax-on-Web) or October (via accountant)
- **Corporate tax (ISOC)**: due within 7 months after fiscal year-end (typically Sep 30 for Dec year-end)

### Database Changes

**Add `vat_frequency` column to `clients`:**
```sql
ALTER TABLE clients ADD COLUMN vat_frequency text DEFAULT 'quarterly';
-- values: 'monthly', 'quarterly', 'none'
```

### Frontend Changes

1. **`ClientNew.tsx`** — Add a "VAT declaration frequency" select (Monthly / Quarterly / None) in the client form

2. **`ClientDetail.tsx`** — 
   - Show the VAT frequency in client info header
   - Add a **"Generate Belgian deadlines"** button that:
     - For businesses: creates VAT return deadlines (monthly or quarterly) + corporate tax filing deadline
     - For physical persons: creates VAT return deadlines (if applicable) + personal income tax filing deadline
     - Checks for existing deadlines to avoid duplicates
   - Allow editing the VAT frequency

3. **`src/hooks/useBelgianDeadlines.ts`** (new) — Helper hook/utility that:
   - Calculates all Belgian VAT due dates for the current fiscal year based on frequency
   - Calculates tax filing deadlines based on client type
   - Uses `useCreateDeadline` to batch-create them linked to the client

### Files to change
- **Migration**: Add `vat_frequency` column to `clients`
- `src/pages/ClientNew.tsx` — VAT frequency selector
- `src/pages/ClientDetail.tsx` — Display frequency + "Generate deadlines" button
- `src/hooks/useBelgianDeadlines.ts` — New: deadline generation logic

