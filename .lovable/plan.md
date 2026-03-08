

## Add In-App Notification Center

Build a notification bell in the app header that alerts users about upcoming deadlines and compliance reviews needing attention.

### What it does
- Shows a bell icon with unread count badge in the top header bar
- Dropdown panel lists upcoming deadlines (due within 7 days) and overdue items
- Lists compliance reviews that are expired or due for renewal
- Notifications are computed in real-time from existing `deadlines` and `client_compliance` tables — no new database tables needed
- Mark individual notifications as "dismissed" (stored in localStorage to keep it simple)

### Changes

1. **`src/components/NotificationCenter.tsx`** (new) — Bell icon component with:
   - Popover dropdown showing categorized notifications:
     - "Overdue" deadlines (red)
     - "Due within 7 days" deadlines (amber)
     - Compliance reviews with `kyc_status = 'expired'` or approaching expiry
   - Unread count badge on the bell icon
   - Click a notification to navigate to the relevant client or deadline
   - "Dismiss all" and per-item dismiss (persisted in localStorage)

2. **`src/hooks/useNotifications.ts`** (new) — Hook that:
   - Queries `deadlines` for items due within 7 days or overdue (status != 'completed')
   - Queries `client_compliance` for expired KYC or missing GDPR consent
   - Joins with `clients` for display names
   - Combines and sorts by urgency
   - Filters out dismissed notification IDs from localStorage

3. **`src/components/AppLayout.tsx`** — Add `<NotificationCenter />` to the header bar next to the sidebar trigger

### Files to create/modify
- `src/components/NotificationCenter.tsx` (new)
- `src/hooks/useNotifications.ts` (new)
- `src/components/AppLayout.tsx` (add notification bell to header)

