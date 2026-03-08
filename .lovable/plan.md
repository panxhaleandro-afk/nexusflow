

## Plan: Switch Default Email Language to French

The AI-generated emails (VAT and general documents) and hardcoded fallback templates are all currently in Dutch. The user wants them in French by default.

### Changes

#### 1. Edge Function `supabase/functions/parse-vat-pdf/index.ts`

**VAT email generation (lines 108-125)** — rewrite all hardcoded Dutch email strings to French:
- "BTW-aangifte" → "Déclaration TVA"
- "te betalen" → "à payer"  
- "terug te vorderen" → "à récupérer"
- "Beste" → "Bonjour"
- "Met vriendelijke groeten" → "Cordialement"
- "vak 71/72" → "case 71/72"
- "FOD Financiën" → "SPF Finances"

**General document AI prompt (lines 183-189)** — change system prompt from Dutch to French:
- "Generate short, professional emails in Dutch (Flemish style)" → "Generate short, professional emails in French"
- "Beste" → "Bonjour", "Met vriendelijke groeten" → "Cordialement"

**Category labels (lines 160-168)** — translate to French:
- "BTW-aangifte" → "Déclaration TVA", "Personenbelasting" → "Impôt des personnes physiques", etc.

**Fallback email (lines 228-229)** — translate to French.

#### 2. Email Composer `src/components/EmailComposer.tsx`

- Change `currentLang` default from `"nl"` to `"fr"` so the language selector starts on French.

### Files Changed
- `supabase/functions/parse-vat-pdf/index.ts` — all email content in French
- `src/components/EmailComposer.tsx` — default language set to `"fr"`

