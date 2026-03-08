

## Plan: Redesign Invoice PDF — More Polished & Readable

### Current Issues (from screenshot)
- Logo cramped against "FACTURE" title, no breathing room
- Client info and metadata overlap visually
- Table styling is plain
- Totals section lacks visual hierarchy
- Payment box feels flat

### Redesign Approach

**Single file change**: `src/lib/generateInvoicePdf.ts`

**Layout redesign:**

```text
┌─────────────────────────────────────────┐
│  [LOGO 40x20]          Émetteur block   │  ← Logo bigger, 40x20mm with 8mm padding below
│                         right-aligned    │
│                                         │
├── gold accent line (2pt) ───────────────┤  ← Colored accent line instead of grey
│                                         │
│  FACTURE                                │  ← Title bigger (28pt), dark slate color
│  N° INV-2026-2369                       │  ← Subtitle in muted gold
│                                         │
│  ┌─────────────┐    ┌─────────────────┐ │
│  │ Client       │    │ Date émission   │ │  ← Two distinct cards with light bg
│  │ TipTong      │    │ 08/03/2026      │ │
│  │ Address...   │    │ Échéance        │ │
│  │ TVA: BE...   │    │ —               │ │
│  └─────────────┘    └─────────────────┘ │
│                                         │
│  ┌─ Table with rounded header ────────┐ │  ← Header: dark navy with gold accent
│  │ Description  Qté  PU   TVA  Total  │ │     Alternating rows lighter
│  │ ...                                │ │     More padding (4mm cells)
│  └────────────────────────────────────┘ │
│                                         │
│              Sous-total    € 465,00     │  ← Right-aligned totals with subtle lines
│              TVA (21%)     €  97,65     │
│           ─────────────────────────     │
│              TOTAL TTC     € 562,65     │  ← Large, bold, with accent color
│                                         │
│  ┌─ Payment box (soft gold bg) ──────┐  │  ← Warm accent background
│  │ Communication: +++002/0262/36939+++│  │     IBAN on same row
│  └───────────────────────────────────┘  │
│                                         │
│  EN 16931 footer · notes                │
└─────────────────────────────────────────┘
```

**Key visual improvements:**
- **Logo**: 40x20mm with proper spacing (headerY = 38 after logo)
- **Accent color**: Gold/amber (#B8860B) for dividers and highlights, matching the Entelechy branding
- **Title**: 28pt bold, positioned after logo with clear separation
- **Client & metadata**: Side-by-side rounded boxes with light grey fill for visual separation
- **Table**: Larger cell padding (4mm), navy header (#1E293B), softer alternating rows, rounded feel
- **Totals**: Right-aligned with thin separator, Total TTC in accent color and 14pt
- **Payment box**: Warm gold-tinted background (#FDF6E3), structured communication prominent
- **Footer**: Subtle, small, professional

