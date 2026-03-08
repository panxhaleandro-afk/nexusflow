

## Plan: AI-Powered Client Information Extractor

### What it does
Add an "AI Assistant" button on the Client New form that opens a chat panel. You paste or type unstructured text about a client (email signature, BCE/KBO extract, business card text, notes from a phone call, etc.) and the AI extracts structured fields (company name, VAT number, address, email, phone, NACE codes, etc.) and auto-fills the form.

### Architecture

1. **Edge function** `supabase/functions/extract-client-info/index.ts`
   - Receives raw text from the frontend
   - Calls Lovable AI Gateway (`google/gemini-3-flash-preview`) with tool calling to extract structured client data
   - Uses a tool definition matching the client form fields (company_name, vat_number, address, city, postal_code, country, email, phone, contact_person, client_type, company_number, date_of_birth, nace_codes, tax_regime, vat_frequency)
   - Returns the parsed JSON to the frontend

2. **New component** `src/components/ClientAIExtractor.tsx`
   - A collapsible card or dialog at the top of the ClientNew form
   - Contains a textarea where the user pastes unstructured info
   - "Extract" button calls the edge function
   - On success, auto-fills the form fields via the existing `update()` function
   - Shows a loading spinner while processing
   - Displays which fields were extracted so the user can review before submitting

3. **ClientNew.tsx changes**
   - Import and render `ClientAIExtractor` above the form
   - Pass a callback `onExtracted(data)` that calls `setForm(prev => ({ ...prev, ...data }))` for each extracted field

4. **Config update** — add `[functions.extract-client-info]` with `verify_jwt = false` to `supabase/config.toml`

### Technical details

- Uses Lovable AI with tool calling (not JSON mode) for reliable structured extraction
- Tool schema mirrors the client form fields with descriptions in French/Belgian context (e.g. "Belgian VAT number format BE0xxx.xxx.xxx")
- Non-streaming — single request/response since we need the full structured output
- LOVABLE_API_KEY is already available as a secret
- No DB changes needed

### Files created/modified
| File | Action |
|------|--------|
| `supabase/functions/extract-client-info/index.ts` | Create — edge function with tool calling |
| `src/components/ClientAIExtractor.tsx` | Create — UI component with textarea + extract button |
| `src/pages/ClientNew.tsx` | Edit — add AI extractor component above form |
| `supabase/config.toml` | Edit — add function config |

