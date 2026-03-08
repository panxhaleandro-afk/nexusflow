

## Link Physical Person to Business Entity

### What the user wants
A client (e.g. a freelancer/sole-trader) can be linked to a business entity. In the UI they appear as **one combined view**, but under the hood each entity (person + business) maintains its own separate deadlines, mandates, and compliance records.

### Database Changes

**Add a `client_type` column and a `linked_client_id` self-referencing column to `clients`:**

```sql
ALTER TABLE clients ADD COLUMN client_type text NOT NULL DEFAULT 'business';
-- values: 'business', 'physical_person'

ALTER TABLE clients ADD COLUMN linked_client_id uuid REFERENCES clients(id) ON DELETE SET NULL;
```

This allows:
- A physical person record linked to a business record (or vice versa)
- Each keeps its own rows in `deadlines`, `client_mandates`, `client_compliance`, etc.

### Frontend Changes

1. **Client form (`ClientNew.tsx`)** — Add a "Client type" selector (Business / Physical person). When type is "Physical person", show a dropdown to optionally link to an existing business client (and vice versa). Add fields for personal name when type is physical person.

2. **Client list (`Clients.tsx`)** — Show linked clients as a single row with a small indicator (e.g. "+ linked person"). Filter out the linked sub-entity from the top-level list so they appear as one.

3. **Client detail (`ClientDetail.tsx`)** — Show a combined view:
   - Header shows both names (business + person) with a toggle/tab to switch context
   - **Deadlines tab**: Show deadlines for both entities, clearly labelled which entity they belong to (business vs personal)
   - **Mandates/Compliance/Notes**: Same combined view with entity labels
   - Allow adding deadlines/mandates to either entity from this single view

4. **Deadlines page (`Deadlines.tsx`)** — When a deadline is linked to a client that has a linked entity, show the combined client name. No other changes needed since deadlines already reference `client_id`.

### Summary of files to change
- **Migration**: Add `client_type` and `linked_client_id` columns to `clients`
- `src/pages/ClientNew.tsx` — Type selector + link dropdown
- `src/pages/ClientDetail.tsx` — Combined view with entity labels on deadlines/mandates
- `src/pages/Clients.tsx` — Group linked clients into single rows
- `src/hooks/useClients.ts` — Fetch linked client data

