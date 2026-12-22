-- 1. Hours point at the invoice that bills them, as expenses already do, and flat-fee lines keep their period.
ALTER TABLE public.time_entries ADD COLUMN invoice_id uuid REFERENCES public.invoices(id) ON DELETE SET NULL;
CREATE INDEX time_entries_invoice_idx ON public.time_entries (invoice_id);
ALTER TABLE public.invoice_lines ADD COLUMN billing_period text;
-- Reason of the last failed payment reminder; cleared once a reminder is accepted.
ALTER TABLE public.invoices ADD COLUMN reminder_error text;

UPDATE public.time_entries t SET invoice_id = s.invoice_id
  FROM (SELECT DISTINCT ON (l.time_entry_id) l.time_entry_id, l.invoice_id
          FROM public.invoice_lines l JOIN public.invoices i ON i.id = l.invoice_id
         WHERE l.time_entry_id IS NOT NULL AND i.status <> 'cancelled'
         ORDER BY l.time_entry_id, l.created_at DESC) s
 WHERE t.id = s.time_entry_id AND t.invoiced;
UPDATE public.invoice_lines SET billing_period = substring(description FROM 'forfait \((\d{4}-\d{2})\)$')
 WHERE flat_fee_id IS NOT NULL;

-- 2. Deleting or cancelling an invoice frees its hours, expenses and flat fees in one place.
CREATE OR REPLACE FUNCTION public.release_invoice_sources()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF OLD.status = 'cancelled' AND NEW.status <> 'cancelled' THEN
      RAISE EXCEPTION 'Une facture annulée ne peut pas être réactivée : ses prestations sont de nouveau à facturer';
    END IF;
    IF NEW.status <> 'cancelled' OR OLD.status = 'cancelled' THEN RETURN NEW; END IF;
  END IF;
  UPDATE public.time_entries SET invoiced = false, invoiced_at = NULL, invoice_id = NULL WHERE invoice_id = OLD.id;
  UPDATE public.expenses SET invoiced = false, invoice_id = NULL WHERE invoice_id = OLD.id;
  -- Only when this invoice billed the latest period of the fee; go back to the previous one.
  UPDATE public.client_flat_fees f
     SET last_billed_period = (SELECT max(o.billing_period) FROM public.invoice_lines o JOIN public.invoices i ON i.id = o.invoice_id
                                WHERE o.flat_fee_id = f.id AND o.invoice_id <> OLD.id AND i.status <> 'cancelled')
    FROM public.invoice_lines l
   WHERE l.invoice_id = OLD.id AND l.flat_fee_id = f.id AND l.billing_period = f.last_billed_period;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END; $$;
REVOKE ALL ON FUNCTION public.release_invoice_sources() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS trg_release_expenses_on_invoice_delete ON public.invoices;
DROP FUNCTION IF EXISTS public.release_expenses_on_invoice_delete();
CREATE TRIGGER trg_release_invoice_sources BEFORE DELETE OR UPDATE OF status ON public.invoices
  FOR EACH ROW EXECUTE FUNCTION public.release_invoice_sources();

-- The release runs with elevated rights, so a line may not point at another firm's flat fee either.
CREATE OR REPLACE FUNCTION public.guard_invoice_line_sources()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL THEN RETURN NEW; END IF;
  IF (NEW.expense_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.expenses s WHERE s.id = NEW.expense_id AND s.created_by IN (SELECT public.firm_managed_user_ids())))
  OR (NEW.time_entry_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.time_entries s WHERE s.id = NEW.time_entry_id AND s.created_by IN (SELECT public.firm_managed_user_ids())))
  OR (NEW.flat_fee_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.client_flat_fees s WHERE s.id = NEW.flat_fee_id AND s.created_by IN (SELECT public.firm_managed_user_ids())))
  OR (NEW.advance_origin_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.invoices s WHERE s.id = NEW.advance_origin_id AND s.created_by IN (SELECT public.firm_managed_user_ids())))
  THEN
    RAISE EXCEPTION 'Cette prestation, ce frais ou cet acompte ne fait pas partie de votre cabinet' USING ERRCODE = 'insufficient_privilege';
  END IF;
  RETURN NEW;
END; $$;
DROP TRIGGER trg_guard_invoice_line_sources ON public.invoice_lines;
CREATE TRIGGER trg_guard_invoice_line_sources BEFORE INSERT OR UPDATE OF expense_id, time_entry_id, flat_fee_id, advance_origin_id ON public.invoice_lines
  FOR EACH ROW EXECUTE FUNCTION public.guard_invoice_line_sources();

-- 3. Manual invoices: number, lines, sources and totals are written together or not at all.
-- Runs with the caller's own rights, so every RLS policy still applies.
CREATE OR REPLACE FUNCTION public.create_invoice(_invoice jsonb, _lines jsonb, _time_ids uuid[] DEFAULT '{}', _expense_ids uuid[] DEFAULT '{}')
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $fn$
DECLARE inv public.invoices%ROWTYPE; a record; used numeric; n integer; expected integer; sub numeric; vat numeric; debtor uuid := (_invoice ->> 'client_id')::uuid;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Connexion requise' USING ERRCODE = 'insufficient_privilege'; END IF;
 IF jsonb_typeof(_lines) IS DISTINCT FROM 'array' OR jsonb_array_length(_lines) = 0 THEN RAISE EXCEPTION 'La facture n''a aucune ligne'; END IF;
 INSERT INTO public.invoices(created_by, client_id, invoice_number, issue_date, due_date, notes, invoice_kind)
 VALUES (auth.uid(), debtor, public.next_invoice_number(auth.uid()), coalesce((_invoice ->> 'issue_date')::date, current_date),
         (_invoice ->> 'due_date')::date, _invoice ->> 'notes', coalesce(_invoice ->> 'invoice_kind', 'standard')) RETURNING * INTO inv;

 -- A line can only name a source that is billed here.
 SELECT array_agg(DISTINCT id) INTO _time_ids FROM (SELECT unnest(_time_ids) AS id UNION SELECT (l ->> 'time_entry_id')::uuid FROM jsonb_array_elements(_lines) l) s WHERE id IS NOT NULL;
 SELECT array_agg(DISTINCT id) INTO _expense_ids FROM (SELECT unnest(_expense_ids) AS id UNION SELECT (l ->> 'expense_id')::uuid FROM jsonb_array_elements(_lines) l) s WHERE id IS NOT NULL;

 UPDATE public.time_entries t SET invoiced = true, invoiced_at = now(), invoice_id = inv.id
  WHERE t.id = ANY(_time_ids) AND t.billable AND NOT t.invoiced AND t.approval_status = 'approved' AND t.hourly_rate IS NOT NULL
    AND coalesce((SELECT c.billing_client_id FROM public.clients c WHERE c.id = t.client_id), t.client_id) = debtor;
 GET DIAGNOSTICS n = ROW_COUNT;
 expected := coalesce(cardinality(_time_ids), 0);
 IF n <> expected THEN RAISE EXCEPTION 'Des prestations ont été modifiées ou déjà facturées, ou n''ont pas de tarif. Rechargez la page.'; END IF;

 UPDATE public.expenses x SET invoiced = true, invoice_id = inv.id
  WHERE x.id = ANY(_expense_ids) AND x.rebillable AND NOT x.invoiced
    AND coalesce((SELECT c.billing_client_id FROM public.clients c WHERE c.id = x.client_id), x.client_id) = debtor;
 GET DIAGNOSTICS n = ROW_COUNT;
 expected := coalesce(cardinality(_expense_ids), 0);
 IF n <> expected THEN RAISE EXCEPTION 'Des frais ont été modifiés ou déjà facturés. Rechargez la page.'; END IF;

 INSERT INTO public.invoice_lines(invoice_id, time_entry_id, expense_id, description, quantity, unit_price, vat_rate, line_total, is_advance_deduction, advance_origin_id)
 SELECT inv.id, l.time_entry_id, l.expense_id, l.description, l.quantity, l.unit_price, coalesce(l.vat_rate, 21), l.line_total, coalesce(l.is_advance_deduction, false), l.advance_origin_id
   FROM jsonb_to_recordset(_lines) AS l(time_entry_id uuid, expense_id uuid, description text, quantity numeric, unit_price numeric, vat_rate numeric, line_total numeric, is_advance_deduction boolean, advance_origin_id uuid);

 -- An advance can never be deducted for more than it was invoiced for.
 FOR a IN SELECT i.id, i.subtotal, i.client_id, i.invoice_kind, i.status FROM public.invoices i
           WHERE i.id IN (SELECT advance_origin_id FROM public.invoice_lines WHERE invoice_id = inv.id) ORDER BY i.id FOR UPDATE LOOP
  SELECT coalesce(sum(-l.line_total), 0) INTO used FROM public.invoice_lines l JOIN public.invoices i ON i.id = l.invoice_id
   WHERE l.advance_origin_id = a.id AND l.is_advance_deduction AND i.status <> 'cancelled';
  IF a.client_id <> debtor OR a.invoice_kind <> 'advance' OR a.status NOT IN ('sent', 'paid') OR used > a.subtotal + 0.005 THEN
   RAISE EXCEPTION 'Un acompte a déjà été déduit ou n''est plus disponible. Rechargez la page.';
  END IF;
 END LOOP;

 SELECT round(sum(line_total), 2), round(sum(line_total * vat_rate / 100), 2) INTO sub, vat FROM public.invoice_lines WHERE invoice_id = inv.id;
 UPDATE public.invoices SET subtotal = sub, vat_amount = vat, total = sub + vat WHERE id = inv.id RETURNING * INTO inv;
 RETURN to_jsonb(inv);
END;
$fn$;
REVOKE ALL ON FUNCTION public.create_invoice(jsonb, jsonb, uuid[], uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_invoice(jsonb, jsonb, uuid[], uuid[]) TO authenticated;

-- 4. Monthly drafts belong to the firm owner and cover the hours, expenses and fees of all active members.
CREATE OR REPLACE FUNCTION public.prepare_monthly_invoice(_user uuid, _client uuid, _period text, _time_ids uuid[], _expense_ids uuid[], _fee_ids uuid[])
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $fn$
DECLARE inv uuid; num text; e public.time_entries%ROWTYPE; x public.expenses%ROWTYPE; f public.client_flat_fees%ROWTYPE; a public.invoices%ROWTYPE; c public.clients%ROWTYPE; src text; qty numeric; base numeric; rate numeric; sub numeric; vat numeric; used numeric; remaining numeric; n integer; pend date; m integer; due_month integer; members uuid[];
BEGIN
 IF _period !~ '^[0-9]{4}-(0[1-9]|1[0-2])$' THEN RAISE EXCEPTION 'Période invalide'; END IF;
 pend := ((_period || '-01')::date + interval '1 month' - interval '1 day')::date;
 m := extract(month FROM pend)::integer;
 PERFORM pg_advisory_xact_lock(hashtextextended('monthly:' || _user::text, 0));
 SELECT * INTO c FROM public.clients WHERE id = _client;
 IF NOT FOUND THEN RAISE EXCEPTION 'Client introuvable'; END IF;
 -- The firm owner bills the work of every active member.
 SELECT array_agg(DISTINCT id) INTO members FROM (SELECT _user AS id UNION SELECT fm.user_id FROM public.firm_members fm JOIN public.firms o ON o.id = fm.firm_id WHERE o.owner_id = _user AND fm.status = 'active' AND fm.user_id IS NOT NULL) s;
 num := public.next_invoice_number(_user);
 INSERT INTO public.invoices(created_by, client_id, invoice_number, issue_date, due_date, status, subtotal, vat_amount, total, notes)
 VALUES (_user, _client, num, current_date, current_date + coalesce(c.payment_delay_days, 30), 'draft', 0, 0, 0, 'Facturation mensuelle — ' || _period) RETURNING id INTO inv;
 FOR e IN SELECT * FROM public.time_entries WHERE id = ANY(_time_ids) AND created_by = ANY(members) AND billable AND NOT invoiced AND approval_status = 'approved' AND NOT is_test_data AND date <= pend FOR UPDATE LOOP
  IF coalesce((SELECT billing_client_id FROM public.clients WHERE id = e.client_id), e.client_id) IS DISTINCT FROM _client THEN RAISE EXCEPTION 'Destination de facturation modifiée'; END IF;
  IF e.hourly_rate IS NULL OR e.hourly_rate < 0 OR e.duration_minutes <= 0 THEN RAISE EXCEPTION 'Durée ou tarif manquant'; END IF;
  SELECT company_name INTO src FROM public.clients WHERE id = e.client_id;
  qty := round(e.duration_minutes::numeric / 60, 4);
  INSERT INTO public.invoice_lines(invoice_id, time_entry_id, description, quantity, unit_price, vat_rate, line_total)
  VALUES (inv, e.id, (CASE WHEN e.client_id <> _client THEN src || ' — ' ELSE '' END) || coalesce(e.description, 'Prestation') || ' (' || to_char(e.date, 'DD/MM/YYYY') || ')', qty, e.hourly_rate, 21, round(qty * e.hourly_rate, 2));
  UPDATE public.time_entries SET invoiced = true, invoiced_at = now(), invoice_id = inv WHERE id = e.id;
 END LOOP;
 FOR x IN SELECT * FROM public.expenses WHERE id = ANY(_expense_ids) AND created_by = ANY(members) AND rebillable AND NOT invoiced AND NOT is_test_data AND expense_date <= pend FOR UPDATE LOOP
  IF coalesce((SELECT billing_client_id FROM public.clients WHERE id = x.client_id), x.client_id) IS DISTINCT FROM _client THEN RAISE EXCEPTION 'Destination de facturation modifiée'; END IF;
  SELECT company_name INTO src FROM public.clients WHERE id = x.client_id;
  base := round(x.amount * (1 + x.markup_percent / 100), 2);
  rate := 21;
  IF x.amount > 0 AND x.vat_amount IS NOT NULL THEN rate := round(x.vat_amount / x.amount * 100); END IF;
  INSERT INTO public.invoice_lines(invoice_id, expense_id, description, quantity, unit_price, vat_rate, line_total)
  VALUES (inv, x.id, (CASE WHEN x.client_id <> _client THEN src || ' — ' ELSE '' END) || 'Frais refacturés — ' || coalesce(x.description, x.category) || ' (' || to_char(x.expense_date, 'DD/MM/YYYY') || ')', 1, base, rate, base);
  UPDATE public.expenses SET invoiced = true, invoice_id = inv WHERE id = x.id;
 END LOOP;
 FOR f IN SELECT * FROM public.client_flat_fees WHERE id = ANY(_fee_ids) AND created_by = ANY(members) AND active AND start_date <= pend AND (end_date IS NULL OR end_date >= (_period || '-01')::date) AND (last_billed_period IS NULL OR last_billed_period < _period) FOR UPDATE LOOP
  IF coalesce((SELECT billing_client_id FROM public.clients WHERE id = f.client_id), f.client_id) IS DISTINCT FROM _client THEN RAISE EXCEPTION 'Destination de facturation modifiée'; END IF;
  IF f.frequency = 'quarterly' AND mod(m, 3) <> 0 THEN CONTINUE; END IF;
  due_month := extract(month FROM f.start_date)::integer - 1;
  IF due_month = 0 THEN due_month := 12; END IF;
  IF f.frequency = 'yearly' AND m <> due_month THEN CONTINUE; END IF;
  SELECT company_name INTO src FROM public.clients WHERE id = f.client_id;
  INSERT INTO public.invoice_lines(invoice_id, flat_fee_id, billing_period, description, quantity, unit_price, vat_rate, line_total)
  VALUES (inv, f.id, _period, (CASE WHEN f.client_id <> _client THEN src || ' — ' ELSE '' END) || f.label || ' — forfait (' || _period || ')', 1, round(f.amount, 2), f.vat_rate, round(f.amount, 2));
  UPDATE public.client_flat_fees SET last_billed_period = _period WHERE id = f.id;
 END LOOP;
 SELECT count(*), coalesce(sum(line_total), 0) INTO n, sub FROM public.invoice_lines WHERE invoice_id = inv;
 IF n = 0 THEN RAISE EXCEPTION 'NO_BILLABLE_LINES'; END IF;
 remaining := sub;
 FOR a IN SELECT * FROM public.invoices WHERE created_by = ANY(members) AND client_id = _client AND invoice_kind = 'advance' AND status IN ('sent', 'paid') AND issue_date <= pend ORDER BY issue_date, id FOR UPDATE LOOP
  SELECT greatest(0, a.subtotal - coalesce(sum(-l.line_total), 0)) INTO base FROM public.invoice_lines l JOIN public.invoices i ON i.id = l.invoice_id WHERE l.advance_origin_id = a.id AND l.is_advance_deduction AND i.status <> 'cancelled';
  used := least(base, greatest(0, remaining));
  IF used > 0 THEN
   rate := 0;
   IF a.subtotal > 0 THEN rate := round(a.vat_amount / a.subtotal * 100, 2); END IF;
   INSERT INTO public.invoice_lines(invoice_id, description, quantity, unit_price, vat_rate, line_total, is_advance_deduction, advance_origin_id)
   VALUES (inv, 'Déduction acompte facture ' || a.invoice_number, 1, -used, rate, -used, true, a.id);
   remaining := remaining - used;
  END IF;
 END LOOP;
 SELECT round(sum(line_total), 2), round(sum(line_total * vat_rate / 100), 2) INTO sub, vat FROM public.invoice_lines WHERE invoice_id = inv;
 UPDATE public.invoices SET subtotal = sub, vat_amount = vat, total = sub + vat WHERE id = inv;
 RETURN jsonb_build_object('invoice_id', inv, 'invoice_number', num, 'client', c.company_name, 'total', sub + vat);
END;
$fn$;
REVOKE ALL ON FUNCTION public.prepare_monthly_invoice(uuid, uuid, text, uuid[], uuid[], uuid[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.prepare_monthly_invoice(uuid, uuid, text, uuid[], uuid[], uuid[]) TO service_role;

-- 5. The old Peppol check used a retired address format and marked everyone as not registered: check those again.
UPDATE public.clients SET peppol_capable = NULL, peppol_lookup_at = NULL, peppol_lookup_error = NULL WHERE peppol_capable = false;
