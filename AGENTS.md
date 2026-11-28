# Architecture rules

- Keep opt-in public-access integration tests against the connected Data API; real permission checks catch policy regressions that mocked tests cannot.- Odoo issues official invoice numbers, sending and payment tracking; NexusFlow invoices are drafts pushed via `supabase/functions/odoo` (JSON-RPC execute_kw), and status is pulled back hourly (cron `odoo-sync-hourly`) — keeps one accounting source of truth.
- The Odoo API key lives in `odoo_settings.api_key`, which authenticated users can write but never select (column grants); only edge functions read it.
- Flat-fee due rules live in `supabase/functions/_shared/flatFees.ts` so the monthly run and Vitest share one implementation.
