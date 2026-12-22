/** What is left to pay on an invoice. Shared by the app and the automatic reminders. */
export interface PaymentInvoice {
  id: string;
  client_id: string;
  invoice_number: string;
  issue_date: string;
  due_date?: string | null;
  status: string;
  total: number | string;
  invoice_kind?: string | null;
  clients?: { company_name?: string | null } | null;
}

export interface PaymentRecord {
  id: string;
  client_id: string;
  invoice_id?: string | null;
  amount: number | string;
  payment_date: string;
  payment_method?: string | null;
  reference?: string | null;
  notes?: string | null;
}

export interface CreditNoteRecord {
  id: string;
  invoice_id: string;
  total: number | string;
  status?: string | null;
}

type InvoicePayment = Pick<PaymentRecord, "invoice_id" | "amount">;
type InvoiceCredit = Pick<CreditNoteRecord, "invoice_id" | "total" | "status">;

export const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export function creditTotalByInvoice(creditNotes: InvoiceCredit[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const cn of creditNotes) {
    if (cn.status === "cancelled" || cn.status === "draft") continue;
    map.set(cn.invoice_id, r2((map.get(cn.invoice_id) ?? 0) + Number(cn.total)));
  }
  return map;
}

export function paymentsByInvoice(payments: InvoicePayment[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const p of payments) {
    if (!p.invoice_id) continue;
    map.set(p.invoice_id, r2((map.get(p.invoice_id) ?? 0) + Number(p.amount)));
  }
  return map;
}

export function invoiceRemainingAmount(
  invoice: Pick<PaymentInvoice, "id" | "status" | "total">,
  payments: InvoicePayment[],
  creditNotes: InvoiceCredit[] = []
): number {
  if (invoice.status !== "sent" && invoice.status !== "paid") return 0;
  const credited = creditTotalByInvoice(creditNotes).get(invoice.id) ?? 0;
  const net = r2(Math.max(0, Number(invoice.total) - credited));
  if (invoice.status === "paid") return 0;
  const paid = paymentsByInvoice(payments).get(invoice.id) ?? 0;
  return r2(Math.max(0, net - paid));
}
