

## Plan: Invoice Color Customization + EPC QR Code

### 1. Database: Add color columns to `company_profiles`

Add two new nullable columns via migration:
```sql
ALTER TABLE public.company_profiles
  ADD COLUMN accent_color text DEFAULT '#B8860B',
  ADD COLUMN secondary_color text DEFAULT '#1E293B';
```

- `accent_color`: Gold/accent lines, total highlights (default: current gold `#B8860B`)
- `secondary_color`: Header/title color (default: current navy `#1E293B`)

### 2. Settings UI: Color pickers in `CompanyProfileSettings.tsx`

Add two color input fields (`<input type="color">`) in the Company Profile card:
- "Couleur accent" (accent_color) — for dividers, highlights, total
- "Couleur principale" (secondary_color) — for headers, table header bg

Include a live preview swatch next to each picker. Wire into the existing form state and save flow.

### 3. QR Code: EPC QR on invoice PDF

Use the **EPC (European Payments Council) QR standard** — widely supported by Belgian banking apps (KBC, BNP, Belfius, ING).

**Approach**: Generate the QR code as a data URL using a lightweight inline QR encoder (no new dependency — use a minimal QR matrix generator embedded in the PDF util, or add `qrcode` package).

**EPC QR payload format**:
```
BCD
002
1
SCT
[BIC]
[Beneficiary Name]
[IBAN]
EUR[Amount]


[Structured Communication]
```

Place QR code (25x25mm) in the payment box area, right-aligned next to the structured communication and IBAN.

### 4. PDF Generation: Use custom colors

Modify `generateInvoicePdf.ts`:
- Accept `accent_color` and `secondary_color` from `SellerInfo`
- Parse hex to RGB tuple with a helper function
- Replace hardcoded `NAVY` and `GOLD` constants with the seller's custom colors
- Render the EPC QR code image in the payment section

### 5. Hook/Type updates

- Update `CompanyProfile` interface in `useCompanyProfile.ts` to include `accent_color` and `secondary_color`
- Update `SellerInfo` in `generateInvoicePdf.ts` to accept these + pass them from the invoice download flow

### Files to modify

| File | Change |
|------|--------|
| Migration SQL | Add `accent_color`, `secondary_color` columns |
| `src/components/CompanyProfileSettings.tsx` | Add color pickers |
| `src/hooks/useCompanyProfile.ts` | Add new fields to interface |
| `src/lib/generateInvoicePdf.ts` | Accept custom colors + generate EPC QR |
| `package.json` | Add `qrcode` dependency for QR generation |
| Invoice download caller | Pass color fields through SellerInfo |

