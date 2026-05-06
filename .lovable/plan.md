## Goal

When creating an invoice from time entries (Invoices page → "Créer une facture depuis les prestations"), let the user collapse all selected entries into a single line per **mandate category** (e.g. "VAT Returns", "Bookkeeping", "Advisory", and "Other" for entries without a mandate). This avoids invoices with dozens of micro-lines.

## UX

In the existing dialog (`src/pages/Invoices.tsx`, around line 805), once a client is selected:

- Add a `Switch` row: **"Regrouper par catégorie de mandat"** with a short helper text:
  *"Une seule ligne par catégorie au lieu d'une par prestation."*
- When ON, the entry preview list is replaced by a grouped preview:
  - One row per mandate category showing: category label, total hours, line total.
  - Entries without a mandate fall under **"Autre"**.
- Subtotal / VAT / Total are unchanged (sum is identical).

## Grouping logic (client-side, before insert)

Group `selectedEntries` by `client_mandates.mandate_type` (fallback `"other"`).

For each group:
- `description`: `"<Mandate label> — prestations du <minDate> au <maxDate>"` (single date if only one).
- `quantity`: sum of `duration_minutes / 60`, rounded to 2 decimals.
- `unit_price`: weighted average hourly rate = `sum(amount) / sum(hours)` (rounded to 2 decimals). If all rates equal, that exact rate is used.
- `vat_rate`: 21.
- `line_total`: sum of per-entry amounts (kept exact so totals match).
- `time_entry_id`: omitted (a merged line cannot reference a single entry).

All underlying `time_entries` are still marked invoiced via the existing `useMarkInvoiced` flow — that already runs on `timeEntryIds` collected from the lines. We need a small tweak so it also marks entries whose lines were merged: pass the full `timeEntryIds` list separately to the mutation rather than deriving it only from `lines[].time_entry_id`.

## Files to change

1. **`src/hooks/useInvoices.ts`** — extend the `createInvoice` mutation input to accept an optional `time_entry_ids?: string[]`. If present, use it for the "mark as invoiced" step instead of (or in addition to) the ids derived from lines.

2. **`src/pages/Invoices.tsx`**
   - Add `groupByCategory` state (default `false`, persisted in `localStorage` as `invoice_group_by_category` for convenience).
   - Add `Switch` UI inside the create dialog.
   - Build `mergedLines` from `selectedEntries` when the toggle is on; otherwise keep current per-entry lines.
   - Pass `time_entry_ids: selectedEntries.map(e => e.id)` to `createInvoice.mutateAsync`.
   - Show a grouped vs. detailed preview list accordingly.

3. **`src/pages/TimeTracking.tsx`** — no changes required. (The "Mark invoiced" recap already operates on entry ids.)

## Edge cases

- Entries without `hourly_rate`: included with unit_price 0; weighted average ignores them safely (sum / hours still works since their amount is 0).
- Single category among selected entries: grouped output is still 1 line, which is fine.
- Mixed VAT rates: not currently supported in the create-from-time flow (hard-coded 21%), so no change needed.

## Out of scope

- Manual invoice dialog (already line-based, no time entries).
- PDF generation: unchanged — it just renders whatever lines are stored.
- Per-line editing after merge: user can still edit lines later via the existing invoice edit flows.
