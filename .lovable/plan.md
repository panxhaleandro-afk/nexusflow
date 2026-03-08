

## Review: Current State vs. Requirements

After reviewing the codebase against the 5 core modules described, here's a gap analysis and phased implementation plan.

---

### What's Already In Place

| Module | Status | Coverage |
|--------|--------|----------|
| **3.1 Client & Mandate** | Mostly done | Client types (business/person), linking, VAT number, frequency, mandates with types/statuses |
| **3.2 VAT/Tax Workflows** | Partial | Deadlines with categories, auto-generation of Belgian deadlines, PDF upload + AI email generation |
| **3.3 Email Templates** | Partial | AI-generated emails on document upload, mailto integration |
| **3.4 Timesheets** | Partial | Time entries with client/mandate linking, live timer, billable flag, hourly rate |
| **3.5 Document Management** | Basic | KYC documents with expiry, deadline file attachments in storage buckets |
| **Compliance (AML/GDPR)** | Good | AML assessments, UBO registry, GDPR requests, client acceptance, audit log |

---

### Key Gaps to Address (Prioritized)

**Phase 1 — Client Data Enrichment (small, high-value)**
- Add `company_number` (KBO/BCE), `nace_codes` (text array), `tax_regime` fields to `clients` table
- Add `intervat_access` and `myminfin_access` text fields for noting authentication/mandate details
- Update ClientNew and ClientDetail forms to capture these fields

**Phase 2 — Deadline Workflow Statuses (medium, high-value)**
- Extend deadline_status enum: add `documents_requested`, `documents_received`, `prepared`, `under_review`, `filed` statuses
- Add `filing_reference` (text) and `filing_date` (date) columns to deadlines table for Intervat/Biztax submission tracking
- Update Deadlines UI to show the richer workflow pipeline and allow status progression

**Phase 3 — Email Template Engine (medium)**
- Create `email_templates` table: `id`, `name`, `subject_template`, `body_template`, `category`, `created_by`
- Pre-seed with standard Belgian templates (VAT filed, documents missing, payment reminder) using `{{client_name}}`, `{{period}}`, `{{vat_balance}}` etc.
- Add a template picker in the deadline/client UI that auto-fills variables from context
- Store sent emails in a `client_correspondence` table for dossier history

**Phase 4 — Invoicing & Profitability (large)**
- Create `billing_rules` table (per mandate: hourly/fixed/subscription, rate, included hours)
- Create `invoices` and `invoice_lines` tables with EN 16931-compatible fields (supplier/customer VAT, line items, VAT breakdowns, payment terms)
- Build invoice generation from time entries + billing rules
- Add profitability dashboard per client/service line

**Phase 5 — Document Management & Retention (medium)**
- Create `client_documents` table with structured metadata: `client_id`, `category` (permanent-legal, permanent-aml, vat-2026, etc.), `tags`, `retention_until`, `legal_hold`, `uploaded_by`
- Build a document browser per client with folder-like category navigation
- Add retention rule engine: flag documents for review/deletion when legal periods expire (10 years for AML data)

---

### Recommended Starting Point

Phase 1 and Phase 2 deliver the most immediate value with moderate effort — they enrich your existing client and deadline modules without requiring new pages. Phase 3 builds on the AI email feature you just implemented. Phases 4 and 5 are larger but can be built incrementally.

### Technical Notes

- Phases 1-2 require database migrations (new columns/enum values) + form updates
- Phase 3 needs a new DB table + template rendering logic (can be done client-side with simple string replacement)
- Phase 4 is the most complex, involving new tables, business logic for invoice generation, and a new page
- Phase 5 leverages the existing `deadline-documents` storage bucket pattern
- All new tables will have RLS policies matching the existing `created_by = auth.uid()` pattern

