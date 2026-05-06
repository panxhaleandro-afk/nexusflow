---
name: PEPPOL Recheck Automation
description: Admin-scheduled daily PEPPOL SMP rechecks with per-client lookup history
type: feature
---
**Cron**: `peppol-recheck-daily` runs at 07:30 UTC, calls edge function `peppol-recheck-cron`.
**Settings (app_settings)**: `peppol_recheck_enabled` (bool string), `peppol_recheck_interval_days` (default 30), `peppol_recheck_batch_size` (default 50).
**Edge function** picks active clients with `peppol_lookup_at` null or older than interval, performs SMP NAPTR + SMP XML lookup (same logic as `peppol-lookup`), updates `clients.peppol_*` and inserts a `peppol_lookup_history` row with `source='cron'`.
**History table**: `peppol_lookup_history` (client_id, capable, participant_id, smp_url, document_types, error, source, created_at). RLS: users see/insert own; admins see all. Manual lookups also record history (`source='manual'`).
**UI**: Admin card `PeppolRecheckSettings` on `/admin` to toggle, configure interval/batch, and "Run now". Per-client `PeppolHistoryCard` on ClientDetail shows last 20 entries.
