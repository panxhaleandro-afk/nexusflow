

## Review: Email Composer Issues

**Problems identified:**

1. **UI labels are in English** — category labels, dialog title, buttons, placeholders all English instead of French
2. **Reset language bug** — line 89 resets `currentLang` to `"nl"` (Dutch) on close instead of `"fr"` (French)
3. **Date locale uses `nl-BE`** — `getTemplateVariables` formats dates in Dutch-Belgian locale instead of `fr-BE`
4. **Default placeholder text in English** — `missing_documents` default uses English brackets

## Plan

### 1. EmailComposer.tsx — Full French UI
- **Category labels** → translate to French: `"Déclaration TVA"`, `"Demande de documents"`, `"Rappel de paiement"`, `"Comptes annuels"`, `"Impôt des sociétés"`, `"IPP"`, `"Général"`
- **Language selector** → reorder: French first, then Dutch, then English
- **Dialog title** → `"Composer un email"`
- **Dialog description** → `"Choisissez un modèle ou utilisez la suggestion IA, puis modifiez et envoyez."`
- **All labels** → `"Modèle"`, `"Langue"`, `"Destinataire"`, `"Objet"`, `"Corps du message"`
- **Buttons** → `"Copier"` / `"Ouvrir dans le client mail"`
- **Placeholder** → `"Sélectionner un modèle…"`
- **AI option** → `"✨ Suggestion générée par IA"`
- **Translating indicator** → `"Traduction en cours…"`
- **Toast messages** → French (`"Email copié"`, `"Traduit en …"`, `"Aucun destinataire"`, `"Échec de la traduction"`)
- **Fix reset bug** — change line 89 from `"nl"` to `"fr"`

### 2. useEmailTemplates.ts — French date format
- Change `toLocaleDateString("nl-BE")` → `toLocaleDateString("fr-BE")` on line 138
- Change default `missing_documents` → `"• [Document 1]\n• [Document 2]"` (already language-neutral, keep as-is)

### Files changed
- `src/components/EmailComposer.tsx` — French UI throughout + fix reset lang
- `src/hooks/useEmailTemplates.ts` — French date locale

