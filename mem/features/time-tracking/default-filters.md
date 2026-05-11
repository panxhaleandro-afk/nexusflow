---
name: Time Tracking default filters
description: Persistent default view on /time — "À facturer" status, full history, persisted in localStorage
type: preference
---
The Time Tracking page (`src/pages/TimeTracking.tsx`) defaults to:
- viewRange = "all" (full history, no month limit) — option labeled "Tout l'historique"
- filterStatus = "uninvoiced" (À facturer)

User choices for viewRange, filterClientId, filterMandateType, and filterStatus are persisted in `localStorage` under the `tt:*` keys and restored on next visit.
