# Architecture rules

- Keep opt-in public-access integration tests against the connected Data API; real permission checks catch policy regressions that mocked tests cannot.- Odoo issues official invoice numbers, sending and payment tracking; NexusFlow invoices are drafts pushed via `supabase/functions/odoo` (JSON-RPC execute_kw), and status is pulled back hourly (cron `odoo-sync-hourly`) — keeps one accounting source of truth.
- The Odoo API key lives in `odoo_settings.api_key`, which authenticated users can write but never select (column grants); only edge functions read it.
- Flat-fee due rules live in `supabase/functions/_shared/flatFees.ts` so the monthly run and Vitest share one implementation.
- VAT declaration XML is parsed by `supabase/functions/_shared/vatXml.ts` with string scanning only (DOCTYPE/ENTITY rejected) — no XXE surface; PDFs fall back to Gemini in `parse-vat-pdf`.
- VAT client e-mails, OGM (mod 97) and the 20th-of-next-month due date live in `src/lib/vat/` so UI and Vitest share one implementation.
- Time entries are invoiceable only when `approval_status = 'approved'` (`src/lib/timeApproval.ts`, mirrored in `monthly-invoicing`); a DB trigger blocks collaborators from approving.
- Collaborator role hides costs/margins: `collaborator_cost_rates` RLS excludes `is_collaborator()`, and `/profitability` checks `canSeeCosts`.
- Advance invoices (`invoice_kind = 'advance'`) are deducted as negative lines with `advance_origin_id`, capped at the final amount; any excess needs a credit note (`src/lib/advances.ts`).
- `assign_role` replaces a user's previous role, so each user has one role; `useUserRole` still picks the highest if several exist.
