---
name: Time Tracking default filters
description: Persistent default view on /time — "À facturer" status, full history, persisted account-level (cross-device) via user_preferences
type: preference
---
The Time Tracking page (`src/pages/TimeTracking.tsx`) defaults to:
- viewRange = "all" (full history, no month limit) — option labeled "Tout l'historique"
- filterStatus = "uninvoiced" (À facturer)

User choices for `viewRange`, `filterClientId`, `filterMandateType`, and `filterStatus` are persisted **per account** in the `public.user_preferences` table (key/value pairs) via the `useUserPreference` hook (`src/hooks/useUserPreference.ts`). They follow the user across devices. localStorage is used only as a fast-paint cache before the DB load resolves.

The generic hook `useUserPreference<T>(key, defaultValue)` can be reused for any other cross-device UI preference.
