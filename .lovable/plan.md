

# Plan: Post-Signup Onboarding Wizard

## Approach

Create a multi-step onboarding wizard page (`/onboarding`) that new users are redirected to after their first login. The wizard has 3 steps:

1. **Welcome** -- greeting with brief intro
2. **Company Profile** -- simplified form (name, VAT, address, IBAN, email)
3. **First Client** -- simplified client creation (name, VAT, email, type)

Detection: On login and on Dashboard mount, check if the user has a `company_profiles` record. If not, redirect to `/onboarding`. Users can skip any step.

## Files

### 1. Create `src/pages/Onboarding.tsx`
- Stepper UI with 3 steps using existing Card/Button/Input components and a Progress bar
- Step 1: Welcome message with "Get Started" button
- Step 2: Company profile form (subset of fields: company_name, vat_number, address, postal_code, city, email, iban). Uses `useUpsertCompanyProfile()` to save
- Step 3: First client form (company_name, vat_number, email, client_type). Uses `useCreateClient()` to save. Has a "Skip" option
- Final: success message with "Go to Dashboard" button
- Each step has Back/Next/Skip navigation

### 2. Edit `src/App.tsx`
- Add `/onboarding` route as a protected route (outside AppLayout, no sidebar)

### 3. Edit `src/pages/Login.tsx`
- After successful login (and MFA if needed), check for existing company profile. If none exists, navigate to `/onboarding` instead of `/dashboard`

### 4. Edit `src/pages/Dashboard.tsx`
- Add a guard at the top: if `useCompanyProfile()` returns null (no profile), redirect to `/onboarding`

No database changes needed -- uses existing `company_profiles` and `clients` tables.

