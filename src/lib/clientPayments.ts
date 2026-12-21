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

export interface BalanceClient {
  id: string;
  company_name: string;
}

export interface DueAdvanceItem {
  invoiceId: string;
  clientId: string;
  clientName: string;
  invoiceNumber: string;
  issueDate: string;
  dueDate: string | null;
  total: number;
  paid: number;
  remaining: number;
  isOverdue: boolean;
}

export interface ClientBalanceSummary {
  clientId: string;
  clientName: string;
  invoicedTotal: number;
  paidTotal: number;
  remainingBalance: number;
  overpayment: number;
  paymentCount: number;
  lastPaymentDate: string | null;
  dueAdvanceCount: number;
  dueAdvanceTotal: number;
}

const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export function localTodayIso(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function creditTotalByInvoice(creditNotes: CreditNoteRecord[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const cn of creditNotes) {
    if (cn.status === "cancelled" || cn.status === "draft") continue;
    map.set(cn.invoice_id, r2((map.get(cn.invoice_id) ?? 0) + Number(cn.total)));
  }
  return map;
}

function paymentsByInvoice(payments: PaymentRecord[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const p of payments) {
    if (!p.invoice_id) continue;
    map.set(p.invoice_id, r2((map.get(p.invoice_id) ?? 0) + Number(p.amount)));
  }
  return map;
}

export function invoiceRemainingAmount(
  invoice: PaymentInvoice,
  payments: PaymentRecord[],
  creditNotes: CreditNoteRecord[] = []
): number {
  if (invoice.status !== "sent" && invoice.status !== "paid") return 0;
  const credited = creditTotalByInvoice(creditNotes).get(invoice.id) ?? 0;
  const net = r2(Math.max(0, Number(invoice.total) - credited));
  if (invoice.status === "paid") return 0;
  const paid = paymentsByInvoice(payments).get(invoice.id) ?? 0;
  return r2(Math.max(0, net - paid));
}

export function dueAdvances(
  invoices: PaymentInvoice[],
  payments: PaymentRecord[],
  creditNotes: CreditNoteRecord[] = [],
  clients: BalanceClient[] = [],
  todayIso = localTodayIso()
): DueAdvanceItem[] {
  const credits = creditTotalByInvoice(creditNotes);
  const paidByInv = paymentsByInvoice(payments);
  const clientNames = new Map(clients.map((c) => [c.id, c.company_name]));
  const items: DueAdvanceItem[] = [];

  for (const inv of invoices) {
    if (inv.invoice_kind !== "advance" || inv.status !== "sent") continue;
    const dueDate = inv.due_date || null;
    if (!dueDate || dueDate > todayIso) continue;
    const net = r2(Math.max(0, Number(inv.total) - (credits.get(inv.id) ?? 0)));
    const paid = r2(paidByInv.get(inv.id) ?? 0);
    const remaining = r2(Math.max(0, net - paid));
    if (remaining <= 0) continue;
    items.push({
      invoiceId: inv.id,
      clientId: inv.client_id,
      clientName: clientNames.get(inv.client_id) || inv.clients?.company_name || "Client",
      invoiceNumber: inv.invoice_number,
      issueDate: inv.issue_date,
      dueDate,
      total: net,
      paid,
      remaining,
      isOverdue: dueDate ? dueDate < todayIso : false,
    });
  }

  return items.sort((a, b) => (a.dueDate ?? a.issueDate).localeCompare(b.dueDate ?? b.issueDate));
}

export function summarizeClientBalances(
  clients: BalanceClient[],
  invoices: PaymentInvoice[],
  payments: PaymentRecord[],
  creditNotes: CreditNoteRecord[] = [],
  todayIso = localTodayIso()
): ClientBalanceSummary[] {
  const credits = creditTotalByInvoice(creditNotes);
  const paidByInv = paymentsByInvoice(payments);
  const advances = dueAdvances(invoices, payments, creditNotes, clients, todayIso);
  const issuedInvoiceIds = new Set<string>();
  const names = new Map(clients.map((c) => [c.id, c.company_name]));

  const rows = new Map<string, ClientBalanceSummary>();
  const ensure = (clientId: string, fallbackName?: string | null) => {
    let row = rows.get(clientId);
    if (!row) {
      row = {
        clientId,
        clientName: names.get(clientId) || fallbackName || "Client",
        invoicedTotal: 0,
        paidTotal: 0,
        remainingBalance: 0,
        overpayment: 0,
        paymentCount: 0,
        lastPaymentDate: null,
        dueAdvanceCount: 0,
        dueAdvanceTotal: 0,
      };
      rows.set(clientId, row);
    }
    return row;
  };

  for (const inv of invoices) {
    if (inv.status !== "sent" && inv.status !== "paid") continue;
    issuedInvoiceIds.add(inv.id);
    const row = ensure(inv.client_id, inv.clients?.company_name);
    const net = r2(Math.max(0, Number(inv.total) - (credits.get(inv.id) ?? 0)));
    const recorded = paidByInv.get(inv.id) ?? 0;
    const effectivePaid = inv.status === "paid" ? Math.max(recorded, net) : recorded;
    row.invoicedTotal = r2(row.invoicedTotal + net);
    row.paidTotal = r2(row.paidTotal + effectivePaid);
  }

  for (const p of payments) {
    const row = ensure(p.client_id);
    row.paymentCount += 1;
    if (!row.lastPaymentDate || p.payment_date > row.lastPaymentDate) {
      row.lastPaymentDate = p.payment_date;
    }
    if (!p.invoice_id || !issuedInvoiceIds.has(p.invoice_id)) {
      row.paidTotal = r2(row.paidTotal + Number(p.amount));
    }
  }

  for (const adv of advances) {
    const row = ensure(adv.clientId, adv.clientName);
    row.dueAdvanceCount += 1;
    row.dueAdvanceTotal = r2(row.dueAdvanceTotal + adv.remaining);
  }

  const list = Array.from(rows.values()).map((row) => ({
    ...row,
    remainingBalance: r2(Math.max(0, row.invoicedTotal - row.paidTotal)),
    overpayment: r2(Math.max(0, row.paidTotal - row.invoicedTotal)),
  }));

  return list.sort((a, b) =>
    b.dueAdvanceTotal - a.dueAdvanceTotal
    || b.remainingBalance - a.remainingBalance
    || a.clientName.localeCompare(b.clientName, "fr")
  );
}

export function summarizeSingleClientBalance(
  client: BalanceClient,
  invoices: PaymentInvoice[],
  payments: PaymentRecord[],
  creditNotes: CreditNoteRecord[] = [],
  todayIso = localTodayIso()
): ClientBalanceSummary {
  const clientInvoices = invoices.filter((i) => i.client_id === client.id);
  const clientPayments = payments.filter((p) => p.client_id === client.id);
  const found = summarizeClientBalances([client], clientInvoices, clientPayments, creditNotes, todayIso)[0];
  return found ?? {
    clientId: client.id,
    clientName: client.company_name,
    invoicedTotal: 0,
    paidTotal: 0,
    remainingBalance: 0,
    overpayment: 0,
    paymentCount: 0,
    lastPaymentDate: null,
    dueAdvanceCount: 0,
    dueAdvanceTotal: 0,
  };
}