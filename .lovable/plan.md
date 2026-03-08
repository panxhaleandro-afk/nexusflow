

## Enhanced AML/KYC Workflows + GDPR Compliance Tools

### What we're building

**1. Enhanced AML/KYC — new database tables + expanded compliance UI**

Currently the `client_compliance` table has basic fields (aml_risk, kyc_status, gdpr_consent). We need to expand significantly:

**Database changes:**
- New `kyc_documents` table — store ID document metadata (type, reference, upload date, expiry date, file path in storage)
- New `ubo_records` table — Ultimate Beneficial Owners (name, nationality, percentage ownership, verification status, linked client)
- New `aml_assessments` table — structured risk assessments (risk factors checklist, source of funds, business activity description, PEP status, overall score, assessor notes, assessment date)
- New `client_acceptance` table — formal client acceptance workflow (acceptance status: pending/accepted/rejected/suspended, reviewed_by, review_date, conditions, reason for rejection)
- New storage bucket `kyc-documents` for ID document uploads
- Add columns to `client_compliance`: `next_review_date`, `pep_status` (boolean), `source_of_funds` (text)

**UI changes in ClientDetail.tsx Compliance tab:**
- **AML Risk Assessment section** — structured form with risk factors (PEP, high-risk country, complex structure, cash-intensive), source of funds field, overall risk auto-calculation
- **KYC Documents section** — upload/list ID documents (passport, eID, company extract), track expiry dates, show warnings for expired docs
- **UBO Register section** — add/edit beneficial owners with ownership %, nationality, verification status
- **Client Acceptance section** — acceptance workflow status, review date, conditions

**2. GDPR Compliance Tools**

**Database changes:**
- New `gdpr_data_requests` table — track data subject requests (type: access/rectification/erasure/restriction, status: pending/in_progress/completed, request_date, completion_date, notes, client_id)
- New `audit_log` table — log all significant data operations (action, table_name, record_id, user_id, timestamp, details jsonb)
- Add to `client_compliance`: `data_retention_reviewed` (boolean), `retention_expiry_date` (date), `privacy_notice_sent` (boolean), `privacy_notice_date` (date)

**UI changes:**
- **GDPR section in Compliance tab** — expanded with privacy notice tracking, data retention review date, consent date display
- **Data Subject Requests sub-section** — create/track/complete GDPR requests per client
- **New "GDPR & Audit" section in Settings page** — view audit log, data retention overview across all clients

### Files to create/modify

**Migrations (single migration):**
- Create `kyc_documents`, `ubo_records`, `aml_assessments`, `client_acceptance`, `gdpr_data_requests`, `audit_log` tables
- Add columns to `client_compliance`
- Create `kyc-documents` storage bucket with RLS
- All tables with `created_by` column and RLS policies matching existing pattern

**Hooks (new files):**
- `src/hooks/useKycDocuments.ts` — CRUD for KYC documents + file upload
- `src/hooks/useUboRecords.ts` — CRUD for UBO entries
- `src/hooks/useAmlAssessments.ts` — CRUD for risk assessments
- `src/hooks/useClientAcceptance.ts` — acceptance workflow
- `src/hooks/useGdprRequests.ts` — data subject request tracking
- `src/hooks/useAuditLog.ts` — read audit log entries

**UI (modified):**
- `src/pages/ClientDetail.tsx` — expand Compliance tab with KYC docs, UBO, AML assessment, acceptance, and GDPR sections
- `src/pages/SettingsPage.tsx` — add GDPR audit log viewer

### Implementation order
1. Database migration (all tables + storage bucket)
2. Hooks for each domain
3. Expand ClientDetail Compliance tab (AML/KYC first, then GDPR)
4. Settings page audit log

