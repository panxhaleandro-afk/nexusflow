

## Plan: AI-generated email for any document upload

Currently, AI email generation only works for VAT return PDFs (extracting Case 71/72). The request is to generate a standard "job done" email for **any** document attachment, not just VAT returns.

### Approach

**Rename and generalize the edge function** `parse-vat-pdf` to handle two modes:
1. **VAT PDFs** (existing): Extract Case 71/72 and generate VAT-specific email (keep current behavior when category is `vat_return`)
2. **General documents** (new): For non-VAT deadlines, use AI to generate a short professional email in Dutch informing the client the task is complete and the document is attached

**Changes:**

1. **Edge function (`supabase/functions/parse-vat-pdf/index.ts`)**
   - Accept a new `category` field in the form data
   - If category is `vat_return`, keep existing VAT parsing logic
   - Otherwise, skip PDF content analysis and use AI to generate a short standard email based on: client name, deadline title, and category — no need to read the PDF content for non-VAT documents
   - Return the same result shape (reuse `suggestedEmail`, `emailSubject`, `clientEmail` fields; set `case71`/`case72` to 0)

2. **Frontend (`src/pages/Deadlines.tsx`)**
   - In `handleFileUpload`: always call the edge function (not just for VAT), passing the deadline's `category`
   - The dialog and email UI already work generically — just needs the data

3. **Update `VatEmailSuggestion` interface** — keep it as-is since the general case just sets case71/case72 to 0, or optionally rename to `EmailSuggestion` for clarity

4. **Dialog UI**: For non-VAT documents, hide the Case 71/72 cards (show them only when either value > 0)

### Technical Details

- The edge function will branch on `category === "vat_return"` to decide whether to analyze the PDF or just generate a generic email
- For generic emails, the AI prompt will be: "Generate a short professional email in Dutch to inform the client that [deadline title] for [period] is complete and the document is attached"
- No database changes needed — the `pdf_parse_jobs` table already supports this
- No new secrets needed

