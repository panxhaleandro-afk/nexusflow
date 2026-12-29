-- 1. Repeating deadlines: one row per client, obligation and period, however often the job or a user creates it.
-- Keys: "be:<client>:<obligation>:<period>" for Belgian obligations, "<first deadline>:<YYYY-MM>" for the user's own.
ALTER TABLE public.deadlines
  ADD COLUMN occurrence_key text CONSTRAINT deadlines_occurrence_key_unique UNIQUE,
  ADD COLUMN recurrence_day smallint CHECK (recurrence_day BETWEEN 1 AND 31),
  -- Set once the next occurrence was created, so an occurrence the user removes does not come back.
  ADD COLUMN next_created_at timestamptz;
CREATE INDEX deadlines_due_date_idx ON public.deadlines (due_date);
CREATE INDEX deadlines_assigned_to_idx ON public.deadlines (assigned_to) WHERE assigned_to IS NOT NULL;
CREATE INDEX tasks_assigned_to_idx ON public.tasks (assigned_to) WHERE assigned_to IS NOT NULL;
CREATE INDEX tasks_deadline_idx ON public.tasks (deadline_id);

-- 2. Hours are linked to the task or deadline they were spent on.
ALTER TABLE public.time_entries
  ADD COLUMN task_id uuid REFERENCES public.tasks(id) ON DELETE SET NULL,
  ADD COLUMN deadline_id uuid REFERENCES public.deadlines(id) ON DELETE SET NULL;
CREATE INDEX time_entries_task_idx ON public.time_entries (task_id) WHERE task_id IS NOT NULL;
CREATE INDEX time_entries_deadline_idx ON public.time_entries (deadline_id) WHERE deadline_id IS NOT NULL;

-- 3. Firm access. Until now a task was visible to its creator only, so assigning it had no effect.
-- Tasks follow their deadline: its author and assignee both see them. The peer check ends the access of a colleague who leaves the firm.
CREATE POLICY "Firm admins manage member tasks" ON public.tasks FOR ALL TO authenticated
  USING (created_by IN (SELECT public.firm_managed_user_ids())) WITH CHECK (created_by IN (SELECT public.firm_managed_user_ids()));
CREATE POLICY "Assignees read deadlines" ON public.deadlines FOR SELECT TO authenticated
  USING (assigned_to = (SELECT auth.uid()) AND created_by IN (SELECT public.firm_peer_user_ids()));
CREATE POLICY "Assignees update deadlines" ON public.deadlines FOR UPDATE TO authenticated
  USING (assigned_to = (SELECT auth.uid()) AND created_by IN (SELECT public.firm_peer_user_ids()))
  WITH CHECK (assigned_to = (SELECT auth.uid()) AND created_by IN (SELECT public.firm_peer_user_ids()));
CREATE POLICY "Assignees read tasks" ON public.tasks FOR SELECT TO authenticated
  USING (created_by IN (SELECT public.firm_peer_user_ids())
    AND (assigned_to = (SELECT auth.uid()) OR deadline_id IN (SELECT d.id FROM public.deadlines d WHERE d.assigned_to = (SELECT auth.uid()) OR d.created_by = (SELECT auth.uid()))));
CREATE POLICY "Assignees update tasks" ON public.tasks FOR UPDATE TO authenticated
  USING (created_by IN (SELECT public.firm_peer_user_ids())
    AND (assigned_to = (SELECT auth.uid()) OR deadline_id IN (SELECT d.id FROM public.deadlines d WHERE d.assigned_to = (SELECT auth.uid()) OR d.created_by = (SELECT auth.uid()))))
  WITH CHECK (created_by IN (SELECT public.firm_peer_user_ids())
    AND (assigned_to = (SELECT auth.uid()) OR deadline_id IN (SELECT d.id FROM public.deadlines d WHERE d.assigned_to = (SELECT auth.uid()) OR d.created_by = (SELECT auth.uid()))));

-- 4. Tasks and deadlines may only point at people, clients and deadlines of the caller's own firm.
CREATE TRIGGER trg_guard_client_reference BEFORE INSERT OR UPDATE OF client_id ON public.deadlines
  FOR EACH ROW EXECUTE FUNCTION public.guard_client_reference();
CREATE TRIGGER trg_guard_client_reference BEFORE INSERT OR UPDATE OF client_id ON public.tasks
  FOR EACH ROW EXECUTE FUNCTION public.guard_client_reference();

CREATE OR REPLACE FUNCTION public.guard_work_item()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  is_new boolean := TG_OP = 'INSERT';
BEGIN
  IF auth.uid() IS NULL THEN RETURN NEW; END IF;
  IF NOT is_new AND NEW.created_by IS DISTINCT FROM OLD.created_by
     AND NOT (OLD.created_by IN (SELECT public.firm_managed_user_ids()) AND NEW.created_by IN (SELECT public.firm_managed_user_ids())) THEN
    RAISE EXCEPTION 'Seul un responsable du cabinet peut changer l''auteur' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF NEW.assigned_to IS NOT NULL AND (is_new OR NEW.assigned_to IS DISTINCT FROM OLD.assigned_to)
     AND NEW.assigned_to NOT IN (SELECT public.firm_peer_user_ids()) THEN
    RAISE EXCEPTION 'Cette personne ne fait pas partie de votre cabinet' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF TG_TABLE_NAME = 'tasks' THEN
    IF NEW.deadline_id IS NOT NULL AND (is_new OR NEW.deadline_id IS DISTINCT FROM OLD.deadline_id)
       AND NOT EXISTS (SELECT 1 FROM public.deadlines d WHERE d.id = NEW.deadline_id AND d.created_by IN (SELECT public.firm_peer_user_ids())) THEN
      RAISE EXCEPTION 'Échéance introuvable dans votre cabinet' USING ERRCODE = 'insufficient_privilege';
    END IF;
  ELSIF NEW.occurrence_key IS NOT NULL AND (is_new OR NEW.occurrence_key IS DISTINCT FROM OLD.occurrence_key)
     AND NOT coalesce(NEW.occurrence_key LIKE 'be:' || NEW.client_id::text || ':%', false) THEN
    -- Otherwise a key could be taken in advance for another firm's client. The daily job writes the other keys.
    RAISE EXCEPTION 'Clé de répétition non valable' USING ERRCODE = 'insufficient_privilege';
  END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER trg_guard_work_item BEFORE INSERT OR UPDATE ON public.deadlines
  FOR EACH ROW EXECUTE FUNCTION public.guard_work_item();
CREATE TRIGGER trg_guard_work_item BEFORE INSERT OR UPDATE ON public.tasks
  FOR EACH ROW EXECUTE FUNCTION public.guard_work_item();

-- 5. A linked entry belongs to the same client and firm as its task or deadline.
CREATE OR REPLACE FUNCTION public.link_time_entry()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  is_new boolean := TG_OP = 'INSERT';
  item record;
BEGIN
  IF NOT is_new AND NEW.client_id IS DISTINCT FROM OLD.client_id
     AND NEW.task_id IS NOT DISTINCT FROM OLD.task_id AND NEW.deadline_id IS NOT DISTINCT FROM OLD.deadline_id THEN
    -- Moving hours to another client takes them off the first client's work.
    NEW.task_id := NULL;
    NEW.deadline_id := NULL;
  END IF;
  IF NEW.task_id IS NOT NULL AND (is_new OR NEW.task_id IS DISTINCT FROM OLD.task_id) THEN
    SELECT t.client_id, t.created_by, t.deadline_id INTO item FROM public.tasks t WHERE t.id = NEW.task_id;
    IF NOT FOUND OR (auth.uid() IS NOT NULL AND item.created_by NOT IN (SELECT public.firm_peer_user_ids())) THEN
      RAISE EXCEPTION 'Tâche introuvable dans votre cabinet' USING ERRCODE = 'insufficient_privilege';
    END IF;
    IF item.client_id IS NOT NULL AND item.client_id IS DISTINCT FROM NEW.client_id THEN
      RAISE EXCEPTION 'Cette tâche concerne un autre client' USING ERRCODE = 'check_violation';
    END IF;
    NEW.deadline_id := item.deadline_id;
  END IF;
  IF NEW.deadline_id IS NOT NULL AND (is_new OR NEW.deadline_id IS DISTINCT FROM OLD.deadline_id) THEN
    SELECT d.client_id, d.created_by INTO item FROM public.deadlines d WHERE d.id = NEW.deadline_id;
    IF NOT FOUND OR (auth.uid() IS NOT NULL AND item.created_by NOT IN (SELECT public.firm_peer_user_ids())) THEN
      RAISE EXCEPTION 'Échéance introuvable dans votre cabinet' USING ERRCODE = 'insufficient_privilege';
    END IF;
    IF item.client_id IS NOT NULL AND item.client_id IS DISTINCT FROM NEW.client_id THEN
      RAISE EXCEPTION 'Cette échéance concerne un autre client' USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER trg_link_time_entry BEFORE INSERT OR UPDATE OF task_id, deadline_id, client_id ON public.time_entries
  FOR EACH ROW EXECUTE FUNCTION public.link_time_entry();
REVOKE ALL ON FUNCTION public.guard_work_item(), public.link_time_entry() FROM PUBLIC, anon, authenticated;

-- 6. Time spent per deadline, limited by the caller's own access to hours.
CREATE OR REPLACE FUNCTION public.deadline_minutes(_ids uuid[])
RETURNS TABLE (deadline_id uuid, minutes bigint) LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public AS $$
  SELECT t.deadline_id, sum(t.duration_minutes)::bigint FROM public.time_entries t WHERE t.deadline_id = ANY(_ids) GROUP BY t.deadline_id
$$;
REVOKE ALL ON FUNCTION public.deadline_minutes(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.deadline_minutes(uuid[]) TO authenticated, service_role;
