

# Fix: Duplicate Invoice Number Constraint Violation

## Problem
The `next_invoice_number` DB function has a race condition. It reads the max invoice number without locking, so concurrent calls can return the same number, causing a unique constraint violation on `invoices.invoice_number`.

## Solution
Two changes:

### 1. Update `next_invoice_number` function
Add `FOR UPDATE` locking to prevent concurrent reads from returning the same sequence number. Wrap in a transaction-safe pattern using `ADVISORY LOCK` (since `FOR UPDATE` on aggregates is tricky).

```sql
CREATE OR REPLACE FUNCTION public.next_invoice_number(_user_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  current_year text := extract(year from now())::text;
  last_seq integer;
BEGIN
  -- Advisory lock per user to prevent race conditions
  PERFORM pg_advisory_xact_lock(hashtext('invoice_number_' || _user_id::text));

  SELECT max(...)
  INTO last_seq
  FROM public.invoices
  WHERE created_by = _user_id
    AND invoice_number LIKE current_year || '-%';

  last_seq := coalesce(last_seq, 0) + 1;
  RETURN current_year || '-' || lpad(last_seq::text, 3, '0');
END;
$$;
```

### 2. Add retry logic in `useCreateInvoice`
As a safety net, if the insert fails with a unique violation, regenerate the number and retry once.

### Files
- **Database migration**: Update `next_invoice_number` function with advisory lock
- **`src/hooks/useInvoices.ts`**: Add retry logic in `useCreateInvoice` mutation

