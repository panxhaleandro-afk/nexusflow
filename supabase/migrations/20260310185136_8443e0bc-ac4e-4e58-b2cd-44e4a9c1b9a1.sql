
-- 1. Drop existing unique constraint on credit_note_number if any
ALTER TABLE public.credit_notes DROP CONSTRAINT IF EXISTS credit_notes_credit_note_number_key;

-- 2. Add composite unique constraint per user
ALTER TABLE public.credit_notes ADD CONSTRAINT credit_notes_created_by_credit_note_number_key UNIQUE (created_by, credit_note_number);

-- 3. Update function to use advisory lock
CREATE OR REPLACE FUNCTION public.next_credit_note_number(_user_id uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  current_year text := extract(year from now())::text;
  last_seq integer;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('credit_note_number_' || _user_id::text));

  SELECT max(
    CASE
      WHEN credit_note_number ~ ('^CN-' || current_year || '-\d+$')
      THEN substring(credit_note_number from length('CN-' || current_year || '-') + 1)::integer
      ELSE 0
    END
  )
  INTO last_seq
  FROM public.credit_notes
  WHERE created_by = _user_id
    AND credit_note_number LIKE 'CN-' || current_year || '-%';

  last_seq := coalesce(last_seq, 0) + 1;
  RETURN 'CN-' || current_year || '-' || lpad(last_seq::text, 3, '0');
END;
$function$;
