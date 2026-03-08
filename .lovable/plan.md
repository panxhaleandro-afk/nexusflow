

## Plan: Billing Analytics & EN 16931 Invoice Data Enhancement

### What exists today
- **Invoices page**: Summary cards (draft/sent/paid totals), invoice table, PDF + UBL XML export
- **Time tracking**: Per-client uninvoiced totals, billable/non-billable tracking with hourly rates
- **Dashboard**: Client counts, deadline stats, charts — but **zero billing/revenue analytics**
- **UBL export**: Already generates EN 16931 compliant XML per invoice — but no batch validation, no `einvoice_status` tracking in UI

### What we'll build

**1. New `BillingAnalytics` component** (added to Invoices page)
- **Profitability per client**: Revenue (paid invoices) vs. time cost (all hours × rate), showing margin per client in a bar chart
- **Revenue per service/mandate type**: Aggregate invoiced amounts by mandate type (VAT Returns, Bookkeeping, etc.) using time entries linked to mandates — pie chart + table
- **Write-off tracking**: Compare billable hours logged vs. actually invoiced amounts per client to surface unbilled/written-off work — highlight clients with >20% write-off ratio
- **Period selector**: Filter all analytics by month/quarter/year
- Uses `recharts` (already installed) for all visualizations

**2. Enhanced Invoices page**
- Add a "Analytics" tab/section above the invoice table with the new `BillingAnalytics` component
- Add `einvoice_status` badge column to the invoices table (already in DB: `not_sent`, `pending`, `sent`, `accepted`, `rejected`)
- Add ability to update e-invoice status from the table

**3. EN 16931 invoice data validation**
- Add a `validateUblData()` function in `src/lib/einvoice/` that checks required Peppol BIS 3.0 fields before export (supplier VAT, customer VAT, valid lines, etc.)
- Show validation warnings in the UBL export flow — if supplier profile is incomplete, show which fields are missing
- Track `einvoice_status` on invoice when UBL is exported (set to `pending`)

### Files created/modified

| File | Action |
|------|--------|
| `src/components/BillingAnalytics.tsx` | Create — profitability, revenue by service, write-off charts |
| `src/lib/einvoice/validateUbl.ts` | Create — validation function for EN 16931 required fields |
| `src/pages/Invoices.tsx` | Edit — add analytics section, einvoice_status column, validation on UBL export |
| `src/lib/einvoice/ubl21Xml.ts` | Edit — minor: export `generateUbl21Xml` for reuse in validation |

### Technical details

- **Profitability calculation**: For each client, sum `total` from paid invoices as revenue; sum `(duration_minutes / 60) * hourly_rate` from all time entries as cost. Margin = revenue - cost.
- **Write-off detection**: Per client, compare total billable time value vs. total invoiced amount. Difference = implicit write-off.
- **Service breakdown**: Join time entries → mandates → mandate_type to group revenue by service category.
- **Validation**: Check supplier name, VAT, address; customer name, VAT; at least one line; all lines have positive amounts. Return array of warnings/errors.
- No database changes needed — all data already exists in `invoices`, `invoice_lines`, `time_entries`, `client_mandates`.

