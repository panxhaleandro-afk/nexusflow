

## Belgian Tax Practice Management — CRM Module

### Overview
A clean, minimal web app for managing your tax practice clients, with authentication, a sidebar navigation, and a comprehensive client management system backed by Supabase.

### 1. Authentication
- Email/password login & signup pages
- User profiles table with auto-creation on signup
- Protected routes — redirect to login if not authenticated
- Password reset flow

### 2. Layout & Navigation
- Clean sidebar (collapsible) with navigation: **Dashboard**, **Clients**, **Settings**
- Top header bar with sidebar trigger and user menu (logout)
- Minimal, spacious design with white backgrounds and subtle borders

### 3. Dashboard
- Overview cards: total clients, active mandates, upcoming compliance reviews
- Recent client activity list
- Quick-action buttons (add client, etc.)

### 4. Client Management (CRM Core)
- **Client list page** with search, filter by status/tags, and sortable table
- **Add/Edit client form** with sections:
  - **Contact info**: Company name, VAT number (Belgian format validation), address, email, phone, contact person
  - **Mandates**: Service types (VAT returns, income tax, corporate tax, annual accounts, etc.) with status (active/inactive) and start/end dates
  - **Compliance**: AML risk classification (low/medium/high), GDPR consent status & date, KYC verification status
  - **Notes & tags**: Free-text notes with timestamps, customizable tags for categorization
- **Client detail page**: All info at a glance with tabs (Overview, Mandates, Compliance, Notes)

### 5. Database Structure (Supabase)
- `profiles` — user profile linked to auth
- `user_roles` — role-based access (admin/user)
- `clients` — core client data (name, VAT, address, email, phone, contact person, created_by)
- `client_mandates` — service types and statuses per client
- `client_compliance` — AML risk level, GDPR consent, KYC status
- `client_notes` — timestamped notes per client
- `client_tags` / `tags` — tagging system
- Row-Level Security on all tables scoped to the authenticated user

### 6. Design
- Clean white/gray palette, minimal shadows
- Card-based layouts with generous spacing
- Lucide icons throughout
- Responsive — works on desktop and tablet

