# Architecture rules

- Client payment tracking stores received payments in `public.client_payments` and shares balance/due-advance rules in `src/lib/clientPayments.ts` (issued invoices net of credit notes minus recorded/paid amounts without double-counting; unpaid `advance` invoices with `due_date <= today` trigger dashboard and client alerts).

- Odoo dashboard send alerts use confirmed `is_move_sent` events in `odoo_sync_log`, never `posted` or `odoo_sent_at` (draft handoff); the same history query refreshes every minute so alerts and transmission details agree.

- Optional Odoo delegation uses `odoo_settings.enabled` and `monthly_auto_transfer`; manual and monthly handoffs share `_shared/odooBilling.ts`, with a transfer lease and stable remote reference for retry recovery. Never post or send remotely; Odoo owns confirmation and Peppol, and local Peppol rejects delegated or linked invoices.

- Draft reminders and the linked invoice queue share `pendingDraftInvoices` without a month cutoff; older unsent drafts stay actionable while issued Odoo invoices are excluded.

- Keep subscription prices and client quotas in `src/lib/subscriptionPricing.ts` for shared presentation and creation guards; annual-only plans always display their upfront total to avoid implying monthly collection.

- Explicit one-hop `clients.billing_client_id` is independent of CRM links; share routing and source labels in `_shared/billingClient.ts` across manual billing, monthly runs and closing so the debtor is consistent and source records remain intact.

- Keep opt-in public-access integration tests against the connected Data API; real permission checks catch policy regressions that mocked tests cannot.- Odoo issues official invoice numbers, sending and payment tracking; NexusFlow invoices are drafts pushed via `supabase/functions/odoo` (JSON-RPC execute_kw), and status is pulled back hourly (cron `odoo-sync-hourly`) — keeps one accounting source of truth.
- `odoo_settings.api_key` and `company_profiles.peppol_api_key` can be written but never selected by authenticated users (column grants after a table-wide REVOKE); only edge functions read them, with the service role. Never `select("*")` on these tables, save them with `src/lib/saveOwnRow.ts` (an upsert needs read access), and grant SELECT explicitly on every new column.
- Flat-fee due rules live in `supabase/functions/_shared/flatFees.ts` so the monthly run and Vitest share one implementation.
- VAT declaration XML is parsed by `supabase/functions/_shared/vatXml.ts` with string scanning only (DOCTYPE/ENTITY rejected) — no XXE surface; PDFs fall back to Gemini in `parse-vat-pdf`.
- VAT client e-mails, OGM (mod 97) and the 20th-of-next-month due date live in `src/lib/vat/` so UI and Vitest share one implementation.
- Time entries are invoiceable only when `approval_status = 'approved'` (`src/lib/timeApproval.ts`, mirrored in `monthly-invoicing`); a DB trigger blocks collaborators from approving.
- Collaborator role hides costs/margins: `collaborator_cost_rates` RLS excludes `is_collaborator()`, and `/profitability` checks `canSeeCosts`.
- Advance invoices (`invoice_kind = 'advance'`) are deducted as negative lines with `advance_origin_id`, capped at the final amount; any excess needs a credit note (`src/lib/advances.ts`).
- `assign_role` replaces a user's previous role, so each user has one role; `useUserRole` still picks the highest if several exist.
- Firm/team access is additive RLS keyed on `created_by`: `firm_managed_user_ids()` (owner/admin/partner sees members' data) and `firm_peer_user_ids()` (members read firm clients); invitations are created only via `supabase/functions/firm-invite` as `invited`, and only the invited person can activate them, through the `respond_firm_invitation` RPC — membership opens their data, so it needs their consent; avoids adding firm_id to every table.
- Approving hours requires `is_firm_approver()` (not a collaborator in user_roles or firm_members), enforced in the `guard_time_entry_approval` trigger on every insert and update: a non-approver changing a billable field of an approved entry sends it back to `draft`, or is refused once invoiced.
- Monthly closing balance rules live in `src/lib/monthlyClosing.ts` (tested); closings store a snapshot so later changes are flagged.
- SPF IBAN/BIC/OGM come from the uploaded acknowledgement/notice first; profile defaults are fallback only; official accounts and IBAN validation live in `src/lib/vat/spfAccounts.ts`. EPC QR payload in `src/lib/vat/epcQr.ts` puts the OGM in remittance text.
- Until an e-mail domain is set up, VAT/VA mails go via mailto with a 30-day signed link to the QR PNG stored in `client-documents`.
- AML risk scoring, review delays (per-user pref `aml_review_years`) and GDPR 30-day due date live in `src/lib/compliance/riskScore.ts` (tested); assessments are stored in `aml_assessments` and mirrored to `client_compliance`; firm owners/admins see members' compliance rows via `firm_managed_user_ids()` RLS.
- Deadline workflow is 5 steps reusing enum values (pending, in_progress, documents_received, completed, filed = "envoyé au client") via `src/lib/deadlineStatus.ts` (tested); `filed` is locked by the `guard_locked_deadline` trigger and only unlocks to `completed` — no enum change needed.
- Document inbox: uploads go to `client-documents/<uid>/inbox/` with `documents.status='unassigned'`; `classify-document` reads them (XML via `_shared/vatXml.ts`, else Gemini) and `src/lib/documentMatch.ts` suggests the client by VAT/BCE then name.
- AdminPulse parsing and preview live in `src/lib/adminpulse/`; the security-invoker `import_adminpulse` RPC writes batches under existing RLS and records per-user source keys — retries are idempotent and imported hours never bypass approval. Source collaborators/categories are preserved as descriptions, not assigned to arbitrary accounts; history is stored as client notes, not official invoices.
- Resolve fiscal references in `src/lib/vat/ogm.ts` using the SPF enterprise-number calculator, with official document references taking priority and personal VA references excluded from enterprise fallback — prevents cross-tax payment-reference errors.
- Monthly drafts are created only by the service-role `prepare_monthly_invoice` RPC, which re-reads sources, locks them and writes lines, advance deductions and totals in one transaction — reruns cannot double-bill or leave partial drafts.
- Users with a verified second factor need an `aal2` session everywhere: `ProtectedRoute`, `requireUser` (`_shared/mfa.ts`) and a restrictive "Require second factor" RLS policy using `mfa_satisfied()`. Every new table needs that policy, and user-facing SECURITY DEFINER functions that skip RLS must call `mfa_satisfied()`.
- Service-role code skips RLS, so it checks ownership with `_shared/firmAccess.ts` before reading or sending a client, expense or receipt; triggers keep `client_id` and invoice-line sources inside the caller's firm.
- Paid AI and lookup calls go through `limitAiCall` (`_shared/aiLimit.ts`) right before the request: one daily counter per user in `ai_usage`, closed when the counter is unreachable, plus an input-length cap.
