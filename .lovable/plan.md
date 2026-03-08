

## Show Client Birthdays on Dashboard

### Current State
The `clients` table has no birthday/date of birth field. We need to add one and display upcoming birthdays on the dashboard.

### Changes

**1. Database Migration**
- Add `date_of_birth date` column to `clients` table (nullable).

**2. `src/pages/ClientNew.tsx` & `src/pages/ClientDetail.tsx`**
- Add a date picker field for "Date of Birth" in the client form so users can enter/edit it.

**3. `src/pages/Dashboard.tsx`**
- Add a new card "Upcoming Birthdays" that:
  - Queries all active clients with a `date_of_birth` set
  - Filters to birthdays occurring in the next 30 days (comparing month/day against today)
  - Shows client name, birthday date, and age they'll turn
  - Sorted by nearest upcoming birthday first
  - Clicking a birthday navigates to the client detail page

### Files to modify
- New migration: `ALTER TABLE clients ADD COLUMN date_of_birth date;`
- `src/pages/ClientNew.tsx` — add date of birth input
- `src/pages/ClientDetail.tsx` — add date of birth input to edit form
- `src/pages/Dashboard.tsx` — add upcoming birthdays card

