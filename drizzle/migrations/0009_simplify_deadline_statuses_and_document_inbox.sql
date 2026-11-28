UPDATE public.deadlines SET status = 'pending' WHERE status = 'overdue';
UPDATE public.deadlines SET status = 'in_progress' WHERE status IN ('documents_requested','prepared','under_review');

CREATE OR REPLACE FUNCTION public.guard_locked_deadline()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF OLD.status = 'filed' THEN
    IF NEW.status = 'completed' THEN
      RETURN NEW; -- unlock
    END IF;
    IF NEW.status <> 'filed'
       OR NEW.title IS DISTINCT FROM OLD.title
       OR NEW.due_date IS DISTINCT FROM OLD.due_date
       OR NEW.description IS DISTINCT FROM OLD.description
       OR NEW.priority IS DISTINCT FROM OLD.priority
       OR NEW.client_id IS DISTINCT FROM OLD.client_id
       OR NEW.category IS DISTINCT FROM OLD.category THEN
      RAISE EXCEPTION 'Échéance verrouillée (envoyée au client). Débloquez-la d''abord.' USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  RETURN NEW;
END; $$;

CREATE TRIGGER trg_guard_locked_deadline BEFORE UPDATE ON public.deadlines
FOR EACH ROW EXECUTE FUNCTION public.guard_locked_deadline();

ALTER TABLE public.documents ALTER COLUMN client_id DROP NOT NULL;
ALTER TABLE public.documents ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'filed';
ALTER TABLE public.documents ADD COLUMN IF NOT EXISTS ai_suggestion jsonb;
CREATE INDEX IF NOT EXISTS documents_created_by_created_at_idx ON public.documents (created_by, created_at DESC);