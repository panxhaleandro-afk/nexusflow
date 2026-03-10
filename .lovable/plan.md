

## Plan: Trier les factures par date la plus récente

The query in `useInvoices` already sorts by `issue_date` descending. However, to ensure the most recent invoices (by creation) always appear first, I'll change the sort to use `created_at` descending instead — this is more reliable as `issue_date` can be manually set to past dates.

### Change

**File: `src/hooks/useInvoices.ts`** (line ~25)
- Change `.order("issue_date", { ascending: false })` to `.order("created_at", { ascending: false })`

This ensures newly created invoices always appear at the top, regardless of the issue date chosen.

