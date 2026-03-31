

# Add Legal Form field to client creation/edit

## Database change
Add a `legal_form` column to the `clients` table (nullable text) via migration:
```sql
ALTER TABLE public.clients ADD COLUMN legal_form text;
```

## Belgian legal forms to offer
SA, SRL, SC, SNC, SCS, SCA, ASBL, AISBL, Fondation, Entreprise individuelle, Société simple, GIE, SE (Société Européenne)

## Files to modify

### 1. `src/pages/ClientNew.tsx`
- Add `legal_form: ""` to the form state
- Add a Select field for legal form next to Company name (visible when `isBusiness`)
- Include `legal_form` in the submit payload

### 2. `src/components/ClientEditDialog.tsx`
- Add `legal_form` to form state and `useEffect` initialization
- Add the same Select field in the edit form
- Include in update payload

### 3. `src/pages/Onboarding.tsx`
- No change needed (minimal client creation form)

### 4. `src/pages/ClientDetail.tsx`
- Display the legal form in the client detail view if set

## UI placement
In the "Type & Identity" card, same row as "Company name" — a new Select dropdown labeled "Forme juridique" shown only for business clients, with common Belgian legal forms as options plus a free-text "Other" option via an Input fallback.

