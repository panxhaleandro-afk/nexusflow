# Project Memory

## Core
Belgian practice management (NexusFlow). App on `/dashboard`, marketing on `/`.
AI uses Gemini 3 Flash, defaults to professional French.
No external payment processors (Stripe postponed). Simulate upgrades via internal DB mutations.
Financial Intelligence and expense tracking are Premium-tier features.
Legal compliance requires opt-in cookie consent and mandatory TOS at signup.
Time Tracking defaults: status "À facturer" + "Tout l'historique"; user filters persisted via localStorage.

## Memories
- [Belgian Tax Logic](mem://features/deadlines/belgian-tax-logic) — VAT, IPP, ISOC deadline generation logic
- [Compliance Framework](mem://features/compliance/regulatory-framework) — AML, PEP, UBO, and GDPR tracking
- [Notifications](mem://features/notifications/system) — 7-day upcoming alerts with local storage dismissal
- [Client Birthdays](mem://features/crm/client-birthdays) — Dashboard tracking of upcoming birthdays (30 days)
- [CRM Profiles](mem://features/crm/extended-profiles) — KBO/BCE, NACE, payment delays, BE VAT prefix
- [Deadline Workflow](mem://features/deadlines/workflow) — Pending to Completed statuses, default views, sub-tasks
- [Email System](mem://features/email/communication-hub) — Template engine, AI translation, transactional invoices
- [Email AI Logic](mem://features/email/ai-generation-logic) — Extract VAT cases 71/72, "job done" notifications
- [Fiscal Automations](mem://features/integrations/belgian-fiscal-automation) — Deep links to portals, XML/ZIP export, Peppol UBL
- [AI Assistant Auto-fill](mem://features/crm/ai-auto-fill-assistant) — Extract unstructured text to CRM fields
- [Obligation Templates](mem://features/deadlines/obligation-templates) — Pre-seeded Belgian templates (locked) vs custom
- [Invoice Formatting](mem://features/billing/analytics-and-manual-invoices) — OGM, IBAN 4-blocks, BIC on new line, EPC QR
- [Financial Dashboard](mem://features/dashboard/financial-insights) — Real-time KPIs and 60-day workload widget
- [Invoice Preview Canvas](mem://features/billing/invoice-preview-logic) — pdfjs-dist usage for robust preview and printing
- [Invoice Lifecycle](mem://features/billing/invoice-lifecycle) — YYYY-NNN format, pg_advisory_xact_lock, sent/paid locking
- [Credit Notes](mem://features/billing/credit-notes) — CN-YYYY-NNN format, partial credit support
- [Payment Reminders](mem://features/billing/payment-reminders) — Daily cron at 07:00, level 1 and 2 (mise en demeure)
- [Subscription Model](mem://features/billing/subscription-model) — Freemium vs Pro pricing, 14-day trials, required payment methods
- [Setup Wizard](mem://features/onboarding/setup-wizard) — Mandatory sequence: plan -> company -> first client
- [Branding](mem://style/branding) — NexusFlow logo visibility, max 65x45mm on invoices
- [BCE/KBO Lookup](mem://features/integrations/bce-kbo-lookup) — Firecrawl Edge function for business data extraction
- [Premium Visuals](mem://style/premium-visual-cues) — ProBadge shimmer, confetti animations
- [AGO Automation](mem://features/deadlines/ago-automation) — Annual General Meeting deadline generator via pg_cron
- [Legal Compliance](mem://architecture/legal-compliance) — GDPR pages, opt-in consent, TOS mandatory
- [Ops & Monitoring](mem://architecture/ops-and-monitoring) — /status page, admin maintenance toggle
- [Purchase Orders](mem://features/procurement/purchase-orders-logic) — BC-YYYY-NNN format, excludes sales components (IBAN/QR)
- [PEPPOL Lookup](mem://features/integrations/peppol-lookup) — SMP discovery per client (DNS NAPTR + SMP XML), capability badge
- [PEPPOL Send](mem://features/integrations/peppol-send) — Outbound UBL 2.1 send via mock/Storecove/Ibanity, transmissions audit trail
- [PEPPOL Webhook](mem://features/integrations/peppol-webhook) — Public MLR callback endpoint, HMAC-signed, auto-reconciles invoice status
- [PEPPOL Recheck Automation](mem://features/integrations/peppol-recheck-automation) — Admin daily cron for stale SMP rechecks + per-client history
- [Falco PEPPOL Integration](mem://features/integrations/peppol-falco) — Outbound send to Falco access point (Bearer + JSON+base64 UBL)
- [Time Tracking Defaults](mem://features/time-tracking/default-filters) — Default "À facturer" + "Tout l'historique", localStorage persistence
