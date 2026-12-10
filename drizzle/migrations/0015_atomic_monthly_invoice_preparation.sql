CREATE OR REPLACE FUNCTION public.prepare_monthly_invoice(_user uuid, _client uuid, _period text, _time_ids uuid[], _expense_ids uuid[], _fee_ids uuid[])
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $fn$
DECLARE inv uuid; num text; e public.time_entries%ROWTYPE; x public.expenses%ROWTYPE; f public.client_flat_fees%ROWTYPE; a public.invoices%ROWTYPE; c public.clients%ROWTYPE; src text; qty numeric; base numeric; rate numeric; sub numeric; vat numeric; used numeric; remaining numeric; n integer; pend date; m integer; due_month integer;
BEGIN
 IF _period !~ '^[0-9]{4}-(0[1-9]|1[0-2])$' THEN RAISE EXCEPTION 'Période invalide'; END IF;
 pend := ((_period || '-01')::date + interval '1 month' - interval '1 day')::date;
 m := extract(month FROM pend)::integer;
 PERFORM pg_advisory_xact_lock(hashtextextended('monthly:' || _user::text, 0));
 SELECT * INTO c FROM public.clients WHERE id = _client;
 IF NOT FOUND THEN RAISE EXCEPTION 'Client introuvable'; END IF;
 num := public.next_invoice_number(_user);
 INSERT INTO public.invoices(created_by, client_id, invoice_number, issue_date, due_date, status, subtotal, vat_amount, total, notes)
 VALUES (_user, _client, num, current_date, current_date + coalesce(c.payment_delay_days, 30), 'draft', 0, 0, 0, 'Facturation mensuelle — ' || _period) RETURNING id INTO inv;
 FOR e IN SELECT * FROM public.time_entries WHERE id = ANY(_time_ids) AND created_by = _user AND billable AND NOT invoiced AND approval_status = 'approved' AND NOT is_test_data AND date <= pend FOR UPDATE LOOP
  IF coalesce((SELECT billing_client_id FROM public.clients WHERE id = e.client_id), e.client_id) IS DISTINCT FROM _client THEN RAISE EXCEPTION 'Destination de facturation modifiée'; END IF;
  IF e.hourly_rate IS NULL OR e.hourly_rate < 0 OR e.duration_minutes <= 0 THEN RAISE EXCEPTION 'Durée ou tarif manquant'; END IF;
  SELECT company_name INTO src FROM public.clients WHERE id = e.client_id;
  qty := e.duration_minutes::numeric / 60;
  INSERT INTO public.invoice_lines(invoice_id, time_entry_id, description, quantity, unit_price, vat_rate, line_total)
  VALUES (inv, e.id, (CASE WHEN e.client_id <> _client THEN src || ' — ' ELSE '' END) || coalesce(e.description, 'Prestation') || ' (' || to_char(e.date, 'DD/MM/YYYY') || ')', round(qty, 4), e.hourly_rate, 21, round(qty * e.hourly_rate, 2));
  UPDATE public.time_entries SET invoiced = true, invoiced_at = now() WHERE id = e.id;
 END LOOP;
 FOR x IN SELECT * FROM public.expenses WHERE id = ANY(_expense_ids) AND created_by = _user AND rebillable AND NOT invoiced AND NOT is_test_data AND expense_date <= pend FOR UPDATE LOOP
  IF coalesce((SELECT billing_client_id FROM public.clients WHERE id = x.client_id), x.client_id) IS DISTINCT FROM _client THEN RAISE EXCEPTION 'Destination de facturation modifiée'; END IF;
  SELECT company_name INTO src FROM public.clients WHERE id = x.client_id;
  base := round(x.amount * (1 + x.markup_percent / 100), 2);
  rate := 21;
  IF x.amount > 0 AND x.vat_amount IS NOT NULL THEN rate := round(x.vat_amount / x.amount * 100); END IF;
  INSERT INTO public.invoice_lines(invoice_id, expense_id, description, quantity, unit_price, vat_rate, line_total)
  VALUES (inv, x.id, (CASE WHEN x.client_id <> _client THEN src || ' — ' ELSE '' END) || 'Frais refacturés — ' || coalesce(x.description, x.category) || ' (' || to_char(x.expense_date, 'DD/MM/YYYY') || ')', 1, base, rate, base);
  UPDATE public.expenses SET invoiced = true, invoice_id = inv WHERE id = x.id;
 END LOOP;
 FOR f IN SELECT * FROM public.client_flat_fees WHERE id = ANY(_fee_ids) AND created_by = _user AND active AND start_date <= pend AND (end_date IS NULL OR end_date >= (_period || '-01')::date) AND (last_billed_period IS NULL OR last_billed_period < _period) FOR UPDATE LOOP
  IF coalesce((SELECT billing_client_id FROM public.clients WHERE id = f.client_id), f.client_id) IS DISTINCT FROM _client THEN RAISE EXCEPTION 'Destination de facturation modifiée'; END IF;
  IF f.frequency = 'quarterly' AND mod(m, 3) <> 0 THEN CONTINUE; END IF;
  due_month := extract(month FROM f.start_date)::integer - 1;
  IF due_month = 0 THEN due_month := 12; END IF;
  IF f.frequency = 'yearly' AND m <> due_month THEN CONTINUE; END IF;
  SELECT company_name INTO src FROM public.clients WHERE id = f.client_id;
  INSERT INTO public.invoice_lines(invoice_id, flat_fee_id, description, quantity, unit_price, vat_rate, line_total)
  VALUES (inv, f.id, (CASE WHEN f.client_id <> _client THEN src || ' — ' ELSE '' END) || f.label || ' — forfait (' || _period || ')', 1, round(f.amount, 2), f.vat_rate, round(f.amount, 2));
  UPDATE public.client_flat_fees SET last_billed_period = _period WHERE id = f.id;
 END LOOP;
 SELECT count(*), coalesce(sum(line_total), 0) INTO n, sub FROM public.invoice_lines WHERE invoice_id = inv;
 IF n = 0 THEN RAISE EXCEPTION 'NO_BILLABLE_LINES'; END IF;
 remaining := sub;
 FOR a IN SELECT * FROM public.invoices WHERE created_by = _user AND client_id = _client AND invoice_kind = 'advance' AND status IN ('sent', 'paid') AND issue_date <= pend ORDER BY issue_date, id FOR UPDATE LOOP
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