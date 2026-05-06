## PEPPOL webhook — receive MLR / delivery callbacks

A public edge function `peppol-webhook` that providers (Storecove/Ibanity/mock) POST to whenever a transmission's status changes (accepted, delivered, rejected, error). It reconciles `peppol_transmissions` and the parent `invoices` row automatically.

### 1. Edge function `supabase/functions/peppol-webhook/index.ts`

- **Public** (no JWT): set `verify_jwt = false` in `supabase/config.toml`.
- **Auth via shared secret**: header `x-peppol-signature: <hmac-sha256(rawBody, PEPPOL_WEBHOOK_SECRET)>` OR `x-peppol-token: <PEPPOL_WEBHOOK_SECRET>` fallback. Reject 401 on mismatch using constant-time comparison.
- **Input** — accept a normalized envelope (we map provider-specific shapes to it):
  ```json
  {
    "message_id": "MOCK-…",        // required; lookup key
    "transmission_id": "uuid",      // optional alternate lookup
    "event": "accepted|delivered|rejected|error",
    "error_code": "string|null",
    "error_message": "string|null",
    "received_at": "ISO-8601",      // optional, defaults to now()
    "raw": { ... }                  // provider-specific payload, stored as response_body addendum
  }
  ```
  Validated with Zod.
- **Lookup** (uses service role since no JWT):
  1. Find row in `peppol_transmissions` by `message_id` (or `transmission_id` if provided).
  2. If not found → 404 with `{ ok:false, reason:"unknown_message" }` (provider can retry).
- **Idempotency**: if the new `event` equals the stored `status` AND `mlr_received_at` is set, return 200 with `{ ok:true, idempotent:true }` and do nothing.
- **Update transmission**:
  - `status` ← event
  - `mlr_received_at` ← received_at || now()
  - `error` ← error_message
  - `response_body` ← merge `{ ...existing, mlr: raw }`
- **Reconcile invoice** (only if this transmission is the latest attempt for the invoice):
  - `delivered` → `einvoice_status='delivered'`, `peppol_delivered_at=received_at`, `peppol_error=null`
  - `accepted` → `einvoice_status='sent'` (only if currently `queued`/`not_sent`), keep `peppol_sent_at`
  - `rejected`/`error` → `einvoice_status='rejected'`, `peppol_error=error_message`
- **Return** `{ ok:true, transmission_id, new_status, invoice_status }`.
- **Logging**: console.log every event for debugging; no PII beyond IDs.

### 2. Configuration

- `supabase/config.toml` block:
  ```toml
  [functions.peppol-webhook]
  verify_jwt = false
  ```
- New secret `PEPPOL_WEBHOOK_SECRET` (request via `add_secret` after plan approval).
- Webhook URL exposed in Settings → e-Invoicing tab as a copy-to-clipboard read-only field: `https://<project>.functions.supabase.co/peppol-webhook` plus the signing secret hint.

### 3. Mock provider hookup

The existing `peppol-send-invoice` mock already marks `delivered` synchronously in test mode, so to demonstrate the webhook end-to-end we add a small "Simulate MLR callback" dev button on the transmissions row (Premium-only / dev-only). It POSTs a sample event to `peppol-webhook` so users can validate the flow before wiring a real provider.

### 4. Frontend

- Settings page: new card **PEPPOL Webhook** with the URL, the signing-secret status (set/not set), and a "Test webhook" button (calls the function with a fake payload).
- `Invoices.tsx` history dialog (already wired to `peppol_transmissions`) gains an "MLR reçu" timestamp column so users see the reconciliation happen.

### 5. Files

- `supabase/functions/peppol-webhook/index.ts` (new)
- `supabase/config.toml` (add function block — append-only)
- `src/pages/Settings.tsx` (webhook URL card)
- `src/components/PeppolWebhookCard.tsx` (new, used in Settings)
- `mem://features/integrations/peppol-webhook` + index update

### 6. Out of scope

- Real provider-specific payload adapters (Storecove/Ibanity headers, JWT-based signatures) — placeholder until provider chosen.
- Inbound supplier invoices (different webhook event type, would need an `incoming_invoices` table).
