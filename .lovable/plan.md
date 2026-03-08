

## Plan: Invoice Amount Display + Mark as Invoiced

### 1. Database Migration
Add `invoiced` (boolean, default false) and `invoiced_at` (timestamptz, nullable) columns to `time_entries`.

### 2. Manual Entry Dialog — Live Amount Preview
In the `ManualEntryDialog`, compute and display the invoice amount in real-time as the user types hours/minutes/rate:
- Show `€ {(hours * 60 + minutes) / 60 * hourlyRate}` below the rate input when both billable and rate are set.

### 3. Time Entry Table — Amount Column
Add an "Amount" column to the entries table showing `€ {(duration_minutes / 60) * hourly_rate}` per row (or "—" if no rate).

### 4. Per-Client Invoice Recap Card
Below the existing summary cards, add a "To Invoice" section that groups **uninvoiced billable entries by client**, showing:
- Client name, total hours, total amount
- A "Mark as Invoiced" button per client that bulk-updates all uninvoiced entries for that client

### 5. Individual "Invoiced" Toggle
Add an invoiced badge/status per row in the table, and allow toggling individual entries. Invoiced entries get a visual distinction (muted styling or checkmark badge).

### Files Changed
- **Migration**: Add `invoiced` + `invoiced_at` to `time_entries`
- **`src/hooks/useTimeEntries.ts`**: Add `useMarkAsInvoiced` mutation (bulk update by client_id)
- **`src/pages/TimeTracking.tsx`**: 
  - ManualEntryDialog: live amount preview
  - Table: add Amount column + invoiced badge
  - New "To Invoice" recap section grouped by client with mark-as-invoiced buttons

