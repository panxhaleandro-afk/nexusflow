CREATE OR REPLACE FUNCTION public.client_payment_overview(_client_id uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public AS $fn$
WITH credits AS (
 SELECT invoice_id, sum(total) AS amount FROM public.credit_notes WHERE status NOT IN ('draft','cancelled') GROUP BY invoice_id
), payments AS (
 SELECT invoice_id, sum(amount) AS amount FROM public.client_payments WHERE invoice_id IS NOT NULL GROUP BY invoice_id
), issued AS (
 SELECT i.*, greatest(0, i.total-coalesce(c.amount,0)) AS net,
 coalesce(p.amount,0) AS recorded,
 CASE WHEN i.status='paid' THEN greatest(coalesce(p.amount,0),greatest(0,i.total-coalesce(c.amount,0))) ELSE coalesce(p.amount,0) END AS received
 FROM public.invoices i LEFT JOIN credits c ON c.invoice_id=i.id LEFT JOIN payments p ON p.invoice_id=i.id
 WHERE i.status IN ('sent','paid') AND (_client_id IS NULL OR i.client_id=_client_id)
), advances AS (
 SELECT i.id AS "invoiceId", i.client_id AS "clientId", coalesce(c.company_name,'Client') AS "clientName",
 coalesce(nullif(i.odoo_name,'/'),i.invoice_number) AS "invoiceNumber", i.issue_date AS "issueDate", i.due_date AS "dueDate", i.net AS total, i.recorded AS paid,
 greatest(0,i.net-i.recorded) AS remaining, coalesce(i.due_date < (now() AT TIME ZONE 'Europe/Brussels')::date,false) AS "isOverdue"
 FROM issued i LEFT JOIN public.clients c ON c.id=i.client_id
 WHERE i.invoice_kind='advance' AND i.status='sent' AND i.due_date IS NOT NULL AND i.due_date <= (now() AT TIME ZONE 'Europe/Brussels')::date AND i.net>i.recorded
), invoice_totals AS (
 SELECT client_id, sum(net) AS invoiced, sum(received) AS received FROM issued GROUP BY client_id
), payment_totals AS (
 SELECT p.client_id, count(*) AS count, max(payment_date) AS last_date,
 sum(CASE WHEN i.id IS NULL THEN p.amount ELSE 0 END) AS free_amount
 FROM public.client_payments p LEFT JOIN issued i ON i.id=p.invoice_id
 WHERE (_client_id IS NULL OR p.client_id=_client_id) GROUP BY p.client_id
), advance_totals AS (
 SELECT "clientId" AS client_id, count(*) AS count, sum(remaining) AS amount FROM advances GROUP BY "clientId"
), ids AS (
 SELECT client_id FROM invoice_totals UNION SELECT client_id FROM payment_totals
 UNION SELECT id FROM public.clients WHERE id=_client_id
), balances AS (
 SELECT ids.client_id AS "clientId", coalesce(c.company_name,'Client') AS "clientName",
 coalesce(i.invoiced,0) AS "invoicedTotal", coalesce(i.received,0)+coalesce(p.free_amount,0) AS "paidTotal",
 greatest(0,coalesce(i.invoiced,0)-coalesce(i.received,0)-coalesce(p.free_amount,0)) AS "remainingBalance",
 greatest(0,coalesce(i.received,0)+coalesce(p.free_amount,0)-coalesce(i.invoiced,0)) AS overpayment,
 coalesce(p.count,0) AS "paymentCount", p.last_date AS "lastPaymentDate", coalesce(a.count,0) AS "dueAdvanceCount", coalesce(a.amount,0) AS "dueAdvanceTotal"
 FROM ids LEFT JOIN public.clients c ON c.id=ids.client_id LEFT JOIN invoice_totals i ON i.client_id=ids.client_id LEFT JOIN payment_totals p ON p.client_id=ids.client_id LEFT JOIN advance_totals a ON a.client_id=ids.client_id
)
SELECT jsonb_build_object('balances',coalesce((SELECT jsonb_agg(b ORDER BY "dueAdvanceTotal" DESC,"remainingBalance" DESC,"clientName") FROM balances b),'[]'::jsonb),'advances',coalesce((SELECT jsonb_agg(a ORDER BY "dueDate","invoiceId") FROM advances a),'[]'::jsonb));
$fn$;
REVOKE ALL ON FUNCTION public.client_payment_overview(uuid) FROM public,anon;
GRANT EXECUTE ON FUNCTION public.client_payment_overview(uuid) TO authenticated,service_role;
ALTER POLICY "Users and firm admins can insert client payments" ON public.client_payments WITH CHECK (((select auth.uid()) = created_by OR created_by IN (SELECT public.firm_managed_user_ids())) AND EXISTS (SELECT 1 FROM public.clients c WHERE c.id=client_id));
ALTER POLICY "Users and firm admins can update client payments" ON public.client_payments WITH CHECK (((select auth.uid()) = created_by OR created_by IN (SELECT public.firm_managed_user_ids())) AND EXISTS (SELECT 1 FROM public.clients c WHERE c.id=client_id));