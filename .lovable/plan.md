

# Plan: Global Search Bar in Header

## Approach

Create a `GlobalSearch` component using the existing `cmdk` (Command) component. It will be a search input in the header that opens a Command palette dialog, filtering across clients, invoices, and deadlines using already-cached React Query data.

## Files

### 1. Create `src/components/GlobalSearch.tsx`
- Renders a search trigger button in the header (Search icon + "Search..." text + `Ctrl+K` shortcut badge)
- Opens a `CommandDialog` on click or `Ctrl+K` / `Cmd+K` keypress
- Uses `useClients()`, `useInvoices()`, `useDeadlines()` hooks to get cached data
- Filters client-side by query string across:
  - **Clients**: `company_name`, `vat_number`, `email` → navigates to `/clients/{id}`
  - **Invoices**: `invoice_number`, client company name → navigates to `/invoices`
  - **Deadlines**: `title`, client company name → navigates to `/deadlines`
- Groups results using `CommandGroup` with labels (Clients, Invoices, Deadlines)
- Uses `useNavigate()` to route on selection

### 2. Edit `src/components/AppLayout.tsx`
- Import and place `<GlobalSearch />` in the header between `SidebarTrigger` and `NotificationCenter`

No database changes needed -- all search is client-side over existing query caches.

