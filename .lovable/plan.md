## Goal

Add a button on each client (detail page + clients list) that triggers a PEPPOL SMP lookup. The result (capable yes/no, supported document types, last-checked timestamp) is stored on the `clients` table and shown as a badge.

## How PEPPOL discovery works (no API key needed)

PEPPOL participants are discovered through a public DNS-based mechanism — no provider account required for *lookup* (transmission still needs an Access Point, but that's a later milestone).

```text
1. Build participant ID:   "0208:<KBO_10digits>"  (Belgian scheme)
                           "9925:<VAT_with_BE>"   (fallback for non-KBO VAT)
2. MD5-hash the lowercased participant ID -> hex
3. Query DNS NAPTR:        b-<md5>.iso6523-actorid-upis.edelivery.tech.ec.europa.eu
4. NAPTR returns the SMP base URL of the participant's Access Point
5. GET <smp_url>/iso6523-actorid-upis::<participant>  -> XML listing
   ServiceMetadataReferences (one per supported document type)
6. Parse hrefs -> extract busdox-docid-qns document type identifiers
   (e.g. urn:oasis:names:specification:ubl:schema:xsd:Invoice-2::Invoice##...
    ::2.1 = PEPPOL BIS Billing 3.0)
```

If step 3 returns NXDOMAIN -> participant is **not** on PEPPOL.

Deno edge functions can resolve DNS via `Deno.resolveDns(hostname, "NAPTR")` (no extra deps) and `fetch` the SMP XML.

## Schema change (migration)

Add columns on `clients`:

| Column | Type | Purpose |
|---|---|---|
| `peppol_capable` | `boolean` | True if reachable on PEPPOL network |
| `peppol_participant_id` | `text` | Resolved participant ID (e.g. `0208:0123456789`) |
| `peppol_document_types` | `text[]` | Array of supported doc-type IDs |
| `peppol_smp_url` | `text` | SMP base URL returned by NAPTR |
| `peppol_lookup_at` | `timestamptz` | Last successful lookup |
| `peppol_lookup_error` | `text` | Last error message (null on success) |

No RLS change needed (existing `auth.uid() = created_by` policy on `clients` covers it).

## Edge function: `peppol-lookup`

`supabase/functions/peppol-lookup/index.ts`

- Auth: validate JWT via `getClaims()` (default `verify_jwt = false` deploys, validate in code).
- Input: `{ client_id: uuid }` (Zod-validated).
- Loads the client (RLS via user's auth header), reads `company_number` then `vat_number` to derive participant ID.
- Performs DNS NAPTR + SMP XML fetch + parse.
- Updates the client row with results (success or error). Returns the updated capability payload.
- CORS headers from `@supabase/supabase-js/cors`.
- Rate-limit: simple in-memory map keyed by `user_id` (one lookup/3 s) — sufficient for manual button clicks.

Document type label mapping kept in a small constant (BIS Billing 3.0, Credit Note, Order, Despatch Advice, Catalogue) so UI can show friendly names.

## Frontend

1. **New hook** `src/hooks/usePeppolLookup.ts` — `useMutation` calling `supabase.functions.invoke('peppol-lookup', { body: { client_id } })`, invalidates the `client` query on success, toast on error.

2. **New component** `src/components/PeppolStatusBadge.tsx` — shows one of:
   - `📡 PEPPOL ✓` (green, with tooltip listing document types + last-checked date)
   - `Not on PEPPOL` (muted)
   - `Never checked` (outline)
   - `Lookup failed` (destructive, tooltip = error)

3. **`ClientDetail.tsx` — Tax & Fiscal card**: append a "PEPPOL" row with `<PeppolStatusBadge>` + a "Check PEPPOL" button (calls the hook, shows spinner while pending).

4. **`Clients.tsx` list**: add a small badge column / inline indicator using `PeppolStatusBadge` (compact variant) so users can scan capability across all clients.

## Out of scope (future milestones)

- Actually *sending* invoices via PEPPOL (requires choosing an Access Point provider — Storecove, Ibanity, or Hermes — and adding their secret).
- Bulk re-check of all clients on a schedule (can be added later as a pg_cron job calling the function).

## Files touched

- `supabase/migrations/<new>.sql` (schema)
- `supabase/functions/peppol-lookup/index.ts` (new)
- `src/hooks/usePeppolLookup.ts` (new)
- `src/components/PeppolStatusBadge.tsx` (new)
- `src/pages/ClientDetail.tsx` (add row + button in Tax & Fiscal card)
- `src/pages/Clients.tsx` (compact badge in row)
- `mem://features/integrations/peppol-lookup` (new memory entry)

Approve to switch to build mode and implement.