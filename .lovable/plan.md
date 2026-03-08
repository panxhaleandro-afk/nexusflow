

## Filter Deadlines by Active Clients + Category Filter

### Current behavior
- Deadlines page shows all deadlines with only a status filter (All / Pending / In Progress / Completed)
- No filtering by category (VAT, Payroll, etc.) or by client status
- The query already joins `clients(company_name)` but doesn't filter by client status

### Changes

**1. `src/hooks/useDeadlines.ts`** — Update query to also fetch `clients(company_name, status)` so we can filter by active clients client-side.

**2. `src/pages/Deadlines.tsx`** — Modify the filter bar:
- **Default view**: Only show deadlines for active clients (`clients.status === 'active'`) that are not completed. Add a toggle/checkbox "Show all clients" to include inactive/archived.
- **Category filter**: Add a second `Select` dropdown next to the status filter for category (`all`, `vat_return`, `income_tax`, `corporate_tax`, `annual_accounts`, `payroll`, `social_contributions`, `advance_payment`, `other`) using the existing `categoryLabels` map and `Constants.public.Enums.deadline_category`.
- Default `statusFilter` changes from `"all"` to `"pending"` (upcoming only by default — excludes completed).
- Apply both filters + active-client filter together in the `filtered` variable.
- Calendar view also receives the filtered deadlines instead of all deadlines.

### Files to modify
- `src/hooks/useDeadlines.ts` — add `status` to the clients select
- `src/pages/Deadlines.tsx` — add category filter, active-clients-only default, update filter logic

