

## Parse PDF on Upload → Extract VAT Info → Suggest Email

### Approach

When a user attaches a PDF to a deadline, we'll use an edge function to extract text from the PDF, look for Belgian VAT declaration cases (71 = VAT to pay, 72 = VAT to recuperate), and return a suggested email for the client.

### Changes

**1. New Edge Function: `supabase/functions/parse-vat-pdf/index.ts`**
- Accepts the uploaded PDF file (or storage path)
- Uses a Lovable AI model (Gemini 2.5 Flash) to extract text/data from the PDF
- Parses for case 71 (VAT to pay) and case 72 (VAT to recuperate) amounts
- Generates a suggested email body based on:
  - Client name (passed as parameter)
  - VAT period (from deadline title/description)
  - Case 71 amount → "VAT amount to be paid: €X"
  - Case 72 amount → "VAT amount to be recuperated: €X"
- Returns: `{ case71?: number, case72?: number, suggestedEmail: string }`

**2. Update `src/pages/Deadlines.tsx`**
- After successful PDF upload in `handleFileUpload`, call the edge function with the file and client/deadline info
- Show a dialog/modal with:
  - Extracted VAT info (case 71 / case 72 amounts)
  - Pre-filled suggested email text
  - "Copy to clipboard" button and optionally a `mailto:` link if client has email
- Add state for the email suggestion dialog

**3. Update `src/hooks/useDeadlines.ts`**
- Update the deadlines query to also select `clients(company_name, status, email)` so we have the client email available

### Flow
1. User clicks paperclip → selects PDF
2. PDF uploads to storage → `file_path` saved to deadline
3. Frontend sends PDF to `parse-vat-pdf` edge function
4. Edge function uses Gemini to read the PDF and extract case 71/72 values
5. Returns suggested email text
6. Dialog appears showing VAT summary + suggested email with copy/send options

### Files to create/modify
- **New**: `supabase/functions/parse-vat-pdf/index.ts` — PDF parsing + email generation
- **Edit**: `src/pages/Deadlines.tsx` — call edge function after upload, show email suggestion dialog
- **Edit**: `src/hooks/useDeadlines.ts` — include client email in query

