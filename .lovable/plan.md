

# Plan: Subscription Selection at Signup + Feature Access Control

## Overview
Add a plan selection step after signup and enforce feature restrictions based on the chosen subscription tier (Freemium, Pro, Enterprise).

## Database Changes

**New table: `subscriptions`**
- `id` (uuid, PK)
- `user_id` (uuid, NOT NULL, unique, references auth.users ON DELETE CASCADE)
- `plan` (text, NOT NULL, default `'freemium'`) -- values: `freemium`, `pro`, `enterprise`
- `billing_period` (text, default `'monthly'`) -- `monthly` or `yearly`
- `trial_ends_at` (timestamptz, nullable) -- 14-day trial for Pro
- `created_at`, `updated_at` (timestamptz)

RLS: users can SELECT/UPDATE their own subscription. INSERT via trigger on signup (auto-create with `freemium`).

**Trigger**: On new user creation, auto-insert a `freemium` subscription row (extend existing `handle_new_user` function).

## New Pages / Components

### 1. Plan Selection Page (`/select-plan`)
- Shown after signup, before onboarding
- Displays the 3 tiers (reuse pricing card design from `Pricing.tsx`)
- Monthly/yearly toggle
- Freemium: activates immediately
- Pro: starts 14-day trial (`trial_ends_at = now() + 14 days`)
- Enterprise: redirects to `/contact`
- Saves choice to `subscriptions` table, then redirects to `/onboarding`

### 2. Subscription Hook (`useSubscription`)
- Fetches current user's subscription from `subscriptions` table
- Computes `effectivePlan`: if `plan === 'pro'` and `trial_ends_at < now()`, treat as `freemium`
- Exposes: `plan`, `isTrialing`, `trialDaysLeft`

### 3. Feature Gate Component (`<FeatureGate>`)
- Props: `requiredPlan: 'pro' | 'enterprise'`, `children`, optional `fallback`
- Checks `useSubscription` and either renders children or shows upgrade prompt
- Used to wrap restricted sections in sidebar and pages

## Feature Restrictions by Plan

| Feature | Freemium | Pro / Trial |
|---|---|---|
| Clients | Max 2 | Unlimited |
| Deadlines | Basic | Advanced |
| Time Tracking | No | Yes |
| Invoices (e-invoicing) | Basic | Full |
| Compliance AML/KYC | No | Yes |
| Expenses (Financial Intelligence) | No | Yes |
| Storage | 100 MB | 2 GB |

## Flow Changes

1. **Signup** → email confirmation → **Login** → check if subscription exists with plan selected → if not, redirect to `/select-plan` → then `/onboarding` → `/dashboard`
2. **Login** (`Login.tsx`): After auth, check `subscriptions` table. If no row or plan not yet selected, redirect to `/select-plan`.
3. **Sidebar** (`AppSidebar.tsx`): Grey out / hide locked modules with upgrade badge for Freemium users (Time Tracking, Compliance, Expenses).
4. **Client creation** (`useCreateClient`): Check client count before insert; if Freemium and already 2 clients, show upgrade toast.

## Files to Create
- `src/pages/SelectPlan.tsx` — plan selection page
- `src/hooks/useSubscription.ts` — subscription data hook
- `src/components/FeatureGate.tsx` — access control wrapper

## Files to Modify
- `src/App.tsx` — add `/select-plan` route
- `src/pages/Login.tsx` — add subscription check in `goAfterLogin`
- `src/components/AppSidebar.tsx` — conditionally show/lock modules
- `src/hooks/useClients.ts` — enforce 2-client limit for Freemium
- Database migration — create `subscriptions` table + update trigger

