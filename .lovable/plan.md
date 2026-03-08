

## Data Model Gap Analysis and Implementation Plan

### Already Implemented (no changes needed)
- **Client** — `clients` table with all Belgian fields (company_number, nace_codes, tax_regime, intervat/myminfin_access, vat_number, vat_frequency, client_type)
- **Mandate/Engagement** — `client_mandates` with type enum, status, dates, notes
- **Time entry** — `time_entries` with billable flag, hourly_rate, invoiced status
- **Email/Communication** — `client_correspondence` + `email_templates` with template rendering
- **AML profile** — `aml_assessments`, `ubo_records`, `client_compliance`, `gdpr_data_requests`

### New Tables to Create

#### 1. `contact_persons` — replaces the single `contact_person` text field
- `id`, `client_id`, `created_by`, `full_name`, `email`, `phone`, `role` (enum: director, ubo, finance, admin, other), `is_primary` (boolean), `notes`, `created_at`, `updated_at`
- RLS: `auth.uid() = created_by`

#### 2. `obligation_types` — parameterised obligation templates
- `id`, `created_by`, `name` (e.g. "Monthly VAT Return"), `category` (reuse deadline_category enum), `frequency` (monthly/quarterly/yearly/once), `due_day_offset` (int — days after period end), `description`, `applies_to` (business/physical_person/both), `created_at`
- Pre-seeded with standard Belgian obligations (monthly VAT day-20, quarterly VAT day-25, IPP, ISOC, annual client listing, intra-Community listing, advance payments)
- RLS: read system rows + manage own

#### 3. `tasks` — granular workflow steps within a deadline/obligation
- `id`, `deadline_id`, `client_id`, `created_by`, `assigned_to` (uuid, nullable), `title`, `description`, `status` (enum: todo, in_progress, done, blocked), `due_date`, `sort_order` (int), `created_at`, `updated_at`
- RLS: `auth.uid() = created_by`

#### 4. `invoices` — billing documents
- `id`, `created_by`, `client_id`, `invoice_number` (text, unique), `issue_date`, `due_date`, `status` (enum: draft, sent, paid, cancelled), `subtotal`, `vat_amount`, `total`, `notes`, `peppol_id` (nullable, for future e-invoicing), `created_at`, `updated_at`
- RLS: `auth.uid() = created_by`

#### 5. `invoice_lines` — line items referencing time entries or fixed fees
- `id`, `invoice_id`, `time_entry_id` (nullable), `description`, `quantity`, `unit_price`, `vat_rate` (default 21), `line_total`, `created_at`
- RLS: via invoice ownership join

#### 6. `documents` — unified document registry
- `id`, `client_id`, `deadline_id` (nullable), `created_by`, `file_path`, `file_name`, `document_type` (text — assessment, return, proof_of_submission, id_document, contract, email_export, other), `tags` (text[]), `notes`, `created_at`
- RLS: `auth.uid() = created_by`
- This consolidates the scattered file references (kyc_documents.file_path, deadlines.file_path) into one browsable registry

### Schema Changes to Existing Tables
- **`deadlines`**: add `assigned_to` (uuid, nullable) and `obligation_type_id` (uuid, nullable FK to obligation_types) to link concrete obligations to their parameterised type
- **`clients`**: keep `contact_person` text field for backward compatibility; UI will migrate to using `contact_persons` table

### UI Changes

#### Contact Persons (ClientDetail.tsx)
- New "Contacts" tab listing all contact persons for the client with add/edit/delete
- Role badges (Director, UBO, Finance, Admin)
- Mark one as primary contact

#### Tasks (Deadlines page + ClientDetail)
- Expandable task list under each deadline row
- Add task button, inline status toggle, assignee display
- Task count badge on deadline rows

#### Invoices (new page + TimeTracking integration)
- New `/invoices` route and sidebar link
- Create invoice from "To Invoice" recap (auto-generates lines from uninvoiced time entries)
- Invoice detail view with line items, totals, status management
- Mark time entries as invoiced when invoice is created

#### Documents (ClientDetail.tsx)
- New "Documents" tab showing unified document list across all types
- Upload with type/tag selection
- Filter by document type

#### Obligation Types (Settings or Deadlines page)
- Manage obligation templates in settings
- When generating deadlines, reference obligation_type_id for traceability

### Migration Summary
One migration with:
1. New enums: `contact_role`, `task_status`, `invoice_status`
2. Six new tables with RLS policies
3. Two ALTER TABLE statements for `deadlines`
4. Pre-seed `obligation_types` with Belgian standard obligations

### Files to Create/Edit
- **New**: `src/hooks/useContactPersons.ts`, `src/hooks/useTasks.ts`, `src/hooks/useInvoices.ts`, `src/hooks/useDocuments.ts`, `src/hooks/useObligationTypes.ts`
- **New**: `src/pages/Invoices.tsx`, `src/components/ContactPersonsTab.tsx`, `src/components/TaskList.tsx`, `src/components/DocumentsTab.tsx`
- **Edit**: `src/pages/ClientDetail.tsx` (add Contacts, Documents tabs)
- **Edit**: `src/pages/Deadlines.tsx` (task subtasks, assigned_to display)
- **Edit**: `src/pages/TimeTracking.tsx` (invoice creation integration)
- **Edit**: `src/components/AppSidebar.tsx` (add Invoices nav link)
- **Edit**: `src/App.tsx` (add /invoices route)

