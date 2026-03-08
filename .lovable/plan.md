

## Belgian-Specific Integration & Automation Enhancements

This is a substantial feature set covering three areas: Intervat/VAT XML export, MyMinfin smart links, and Peppol/EN 16931 e-invoicing readiness. Here's a phased plan focusing on what delivers value today while architecting for future API-based submissions.

---

### Phase 1: VAT Return XML Export (Intervat file generation)

**Goal**: Generate `.vat` XML files conforming to Intervat XSD schemas from existing deadline/VAT data.

**New files**:
- `src/lib/intervat/vatReturnXml.ts` — Pure function that takes a VAT return data object (cases 71/72, client info, period) and produces XML string conforming to the Intervat periodic VAT return schema. Uses template literals (no heavy XML library needed).
- `src/lib/intervat/clientListingXml.ts` — Generates annual client listing XML (VatList-1.3.xsd format).
- `src/lib/intervat/types.ts` — Shared interfaces: `VatReturnData`, `ClientListingData`, `IntervantExportOptions`.

**UI changes**:
- **Deadlines page**: Add "Export Intervat XML" button on VAT return deadlines (status = `filed` or `prepared`). Opens a dialog to review/confirm case amounts, then downloads the `.vat` file.
- **Client detail**: Add "Generate client listing XML" action under a new "Intervat" section in the fiscal tab.

**Architecture note**: The export functions are pure mappers (internal data → XML). This makes it trivial to later replace the "download file" step with an API POST when Intervat opens programmatic submission.

---

### Phase 2: MyMinfin Smart Links

**Goal**: Deep-link users directly to relevant MyMinfin e-service pages per client.

**New file**:
- `src/lib/myminfinLinks.ts` — Utility generating URLs for:
  - Intervat portal: `https://eservices.minfin.fgov.be/intervat/`
  - MyMinfin citizen portal (income tax): `https://eservices.minfin.fgov.be/myminfin-web/`
  - Biztax (corporate tax): `https://eservices.minfin.fgov.be/biztax/`
  - BNB annual accounts: `https://www.nbb.be/en/central-balance-sheet-office`

**UI changes**:
- **Client detail page**: Add a "Portails fiscaux" card with clickable links (open in new tab) contextual to the client type:
  - Business → Intervat, Biztax, BNB
  - Physical person → MyMinfin (IPP)
- Links include the stored `intervat_access` and `myminfin_access` notes as helper text.

**Database**: Add a `myminfin_documents` table (optional, Phase 2b) to store references to assessment notices downloaded from MyMinfin, linked to clients. This can wait until there's real demand.

---

### Phase 3: EN 16931 / Peppol E-Invoicing Readiness

**Goal**: Generate valid EN 16931 UBL 2.1 XML from invoices, store Peppol identifiers, prepare for provider connectivity.

**New files**:
- `src/lib/einvoice/ubl21Xml.ts` — Maps invoice data + seller profile + client info into a UBL 2.1 Invoice XML document conforming to EN 16931 and Peppol BIS 3.0. Key elements: `AccountingSupplierParty`, `AccountingCustomerParty`, `InvoiceLine`, `TaxTotal`, `LegalMonetaryTotal`, Belgian VAT scheme identifiers.
- `src/lib/einvoice/types.ts` — Interfaces for UBL mapping.

**UI changes**:
- **Invoice row actions**: Add "Download UBL XML" button alongside the existing PDF download.
- **Invoice detail/creation**: Show `peppol_id` field (already in DB) more prominently; add it to the manual invoice dialog.

**Database**:
- Add `peppol_endpoint_id` column to `clients` table (stores the client's Peppol participant ID, e.g. `0208:0123456789` for Belgian enterprises).
- Add `einvoice_status` enum column to `invoices` (`not_sent`, `queued`, `sent`, `delivered`, `rejected`) for future provider integration.

**Architecture**: The UBL generator is a pure function. A future edge function can POST the XML to a Peppol Access Point provider API, updating `einvoice_status` on callback.

---

### Summary of changes

| Area | Files | DB changes |
|------|-------|-----------|
| Intervat XML | 3 new lib files, Deadlines.tsx, ClientDetail.tsx | None |
| MyMinfin links | 1 new lib file, ClientDetail.tsx | None (Phase 2b: optional table) |
| EN 16931 UBL | 2 new lib files, Invoices.tsx, ManualInvoiceDialog.tsx | 2 columns: `clients.peppol_endpoint_id`, `invoices.einvoice_status` |

### Implementation order
1. MyMinfin smart links (smallest, immediate value)
2. Intervat VAT XML export (builds on existing VAT deadline data)
3. EN 16931 UBL XML generation (builds on existing invoice module)

