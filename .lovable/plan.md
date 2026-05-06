## Send via PEPPOL — invoice transmission

A "Send via PEPPOL" button on each invoice that builds the UBL 2.1 XML, posts it through an edge function, and updates the invoice's `einvoice_status`, message ID, and timestamps. The provider call is **stubbed** for now (returns a deterministic fake message ID + simulated MLR), but the full DB schema, audit trail, edge function contract, and UI are production-shaped so we can swap a real Storecove/Ibanity client in later by changing one helper.

### 1. Database migration

**Extend `invoices`:**
- `peppol_message_id text` — provider-assigned ID after acceptance
- `peppol_sent_at timestamptz` — first transmission attempt
- `peppol_delivered_at timestamptz` — set when MLR = delivered
- `peppol_error text` — last error message
- (existing `einvoice_status` enum already covers `not_sent | queued | sent | delivered | rejected`)

**Extend `company_profiles` (per-user credentials):**
- `peppol_provider text` — `mock` | `storecove` | `ibanity`
- `peppol_api_key text` — provider key (stored encrypted at rest by Supabase; only edge function reads it)
- `peppol_sender_id text` — the user's own PEPPOL participant ID (e.g., `0208:0123456789`)
- `peppol_test_mode boolean default true`

**New `peppol_transmissions` table (full audit trail):**
- `id uuid pk`
- `invoice_id uuid not null`
- `created_by uuid not null` (RLS: `auth.uid() = created_by`)
- `attempt_number int not null` — 1-indexed per invoice
- `direction text` — always `outbound` for now
- `provider text` — snapshot of provider used
- `participant_id_sender text`, `participant_id_receiver text`
- `document_type text` — e.g., `urn:...:Invoice-2::Invoice##...`
- `request_payload text` — UBL XML sent (truncated >100KB)
- `response_status int`, `response_body jsonb`
- `message_id text` — provider message ID
- `status text` — `pending | accepted | delivered | rejected | error`
- `error text`
- `mlr_received_at timestamptz` — when MLR callback updates this row
- `created_at timestamptz default now()`

RLS: same `created_by = auth.uid()` ALL policy as other tables.

### 2. Edge function `peppol-send-invoice`

- JWT-validated (`getClaims`), CORS, Zod input `{ invoice_id: uuid }`.
- Loads invoice + lines + client + company_profile (service role for join, scoped to `created_by = userId`).
- Validates client has `peppol_capable = true` and `peppol_participant_id` set; otherwise 400.
- Validates company_profile has `peppol_sender_id` and (for non-mock providers) `peppol_api_key`.
- Calls a `providers/{provider}.ts` style switch — implemented inline:
  - `mock` provider: generates `MOCK-<uuid>`, returns 200, simulates MLR-delivered after 2s with a setTimeout-style background update (simple: write `delivered` immediately when `peppol_test_mode = true`).
  - `storecove`/`ibanity`: stubbed to return 501 with explanatory error so the UI shows a clear message.
- Atomically:
  1. Computes next `attempt_number` for this invoice
  2. Inserts a `peppol_transmissions` row (`status = 'pending'`)
  3. Posts to provider (stub)
  4. Updates the row with response (`status`, `message_id`, `response_*`, `error`)
  5. Updates `invoices` (`einvoice_status`, `peppol_message_id`, `peppol_sent_at`, `peppol_delivered_at`, `peppol_error`)
- Rate limit: max 1 send per invoice per 10s.
- Returns `{ status, message_id, transmission_id, attempt_number }`.

Note: a future `peppol-webhook` function will accept MLR callbacks and update both tables — out of scope for this iteration, but the transmissions schema is already shaped for it.

### 3. Frontend

**Hook `src/hooks/usePeppolSend.ts`** — TanStack mutation; on success invalidates `["invoices"]` and `["peppol_transmissions", invoiceId]`; toasts the message ID.

**Component `src/components/PeppolSendButton.tsx`** — Compact icon button (`Send` lucide icon) shown next to the existing UBL export button on each row in `Invoices.tsx`. Disabled and tooltipped when:
- invoice status is `draft` (must be sent/finalized first)
- client not `peppol_capable` ("Run PEPPOL check on client first")
- already `delivered`
Shows a confirm AlertDialog ("Envoyer la facture XXX via PEPPOL au destinataire YYY ?") with provider + test mode badges.

**Component `src/components/PeppolTransmissionHistory.tsx`** — Small dialog opened from a "Historique PEPPOL" entry showing all attempts for an invoice (timestamp, status badge, message ID, error). Reads from `peppol_transmissions`.

**Settings (Settings page → e-Invoicing tab):** add provider dropdown (Mock/Storecove/Ibanity), sender participant ID, API key, test mode toggle — bound to `company_profiles`.

### 4. Out of scope

- Real Storecove/Ibanity HTTP clients (returns 501 with hint to switch later)
- Inbound PEPPOL receive
- MLR webhook endpoint (table is ready)
- Bulk send

### 5. Files

- `supabase/migrations/<ts>_peppol_send.sql`
- `supabase/functions/peppol-send-invoice/index.ts`
- `src/hooks/usePeppolSend.ts`
- `src/components/PeppolSendButton.tsx`
- `src/components/PeppolTransmissionHistory.tsx`
- `src/pages/Invoices.tsx` (wire button + history)
- `src/pages/Settings.tsx` (provider config block)
- `mem://features/integrations/peppol-send` + index update
