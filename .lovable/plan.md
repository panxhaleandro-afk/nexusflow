

# Fix: Invoice Creation Fails with Duplicate Number

## Root Cause

The invoice number "2026-001" already exists in the database, created by **a different user** (`cab9b1a1-...`). The `next_invoice_number` function correctly finds no invoices for the current user and returns "2026-001", but the **unique constraint is global** (`UNIQUE(invoice_number)`), not per-user. So the insert fails, and the retry also fails because the function keeps returning the same number.

## Solution

Change the unique constraint from global to per-user: `UNIQUE(created_by, invoice_number)`. Each accountant should have their own independent invoice numbering sequence.

### Changes

1. **Database migration**: Drop `invoices_invoice_number_key` and create `UNIQUE(created_by, invoice_number)`
2. **No code changes needed** -- the retry logic and RPC function are already correct once the constraint is scoped per-user

