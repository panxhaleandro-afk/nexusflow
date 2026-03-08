

## Plan: Add Logo to Invoices + Pre-fill Company Profile

### What we'll do

1. **Copy the uploaded logo** to `src/assets/entelechy-logo.png` for use in the app, and to `public/images/entelechy-logo.png` for embedding in PDFs (jsPDF needs a base64/URL approach).

2. **Add logo to invoice PDF** (`src/lib/generateInvoicePdf.ts`):
   - Accept an optional `logoBase64` parameter in the `SellerInfo` interface.
   - In the header section, render the logo image (top-left, ~25mm wide) using `doc.addImage()` before the "FACTURE" title.
   - Shift "FACTURE" and invoice number down to accommodate the logo.

3. **Add a `logo_url` column** to the `company_profiles` table via migration, so users can optionally store a logo reference.

4. **Create a logo upload feature** in `CompanyProfileSettings.tsx`:
   - Add a storage bucket `company-logos` (public) via migration.
   - Add an image upload input that saves to the bucket and stores the URL in `company_profiles.logo_url`.
   - Show a preview of the current logo.

5. **Load logo as base64 for PDF export** in `Invoices.tsx`:
   - When exporting PDF, fetch the logo image, convert to base64, and pass it to `generateInvoicePdf`.

6. **Pre-fill company name** — set "Entelechy BE" as default in the company profile form if no profile exists yet.

### Technical details

- **jsPDF image embedding**: Use `doc.addImage(base64, 'PNG', x, y, width, height)`. The logo will be fetched and converted to base64 at export time using a canvas approach.
- **Storage bucket**: Public bucket `company-logos` with RLS policy allowing authenticated users to upload/read their own files (path pattern: `{user_id}/*`).
- **DB migration**: `ALTER TABLE company_profiles ADD COLUMN logo_url text;`
- **Files changed**: `src/lib/generateInvoicePdf.ts`, `src/components/CompanyProfileSettings.tsx`, `src/pages/Invoices.tsx`, `src/hooks/useCompanyProfile.ts`, + 1 migration file, + copy logo asset.

