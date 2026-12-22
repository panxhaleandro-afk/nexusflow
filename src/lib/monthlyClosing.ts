import { billingClientId, type BillingClient } from "../../supabase/functions/_shared/billingClient";
// Monthly closing per client: approved work, advances, sent invoices and balance to invoice.
import { isFlatFeeDue, type FlatFee } from "../../supabase/functions/_shared/flatFees";
import { openAdvanceInvoices } from "./advances";

export interface CEntry { client_id: string | null; date: string; duration_minutes: number; hourly_rate: number | null; billable: boolean; invoiced: boolean; approval_status: string }
export interface CExpense { client_id: string | null; expense_date: string; amount: number; markup_percent: number | null; rebillable: boolean; invoiced: boolean }
export interface CFee extends FlatFee { client_id: string; amount: number }
export interface CInvoice { id: string; client_id: string; issue_date: string; status: string; subtotal: number; invoice_kind?: string | null }

export interface ClosingRow {
  clientId: string;
  approvedHours: number; approvedValue: number;
  pendingHours: number; pendingValue: number;
  expenses: number; flatFees: number;
  advancesInvoiced: number; openAdvances: number;
  invoicedInMonth: number;
  balance: number;
}

const r2 = (n: number) => Math.round(n * 100) / 100;

export function monthlyClosing(period: string, d: { entries: CEntry[]; expenses: CExpense[]; fees: CFee[]; invoices: CInvoice[]; advanceUsed: Record<string, number>; clients?: BillingClient[] }): ClosingRow[] {
  const end = `${period}-31`;
  const rows = new Map<string, ClosingRow>();
  const row = (id: string) => {
    if (!rows.has(id)) rows.set(id, { clientId: id, approvedHours: 0, approvedValue: 0, pendingHours: 0, pendingValue: 0, expenses: 0, flatFees: 0, advancesInvoiced: 0, openAdvances: 0, invoicedInMonth: 0, balance: 0 });
    const result = rows.get(id);
    if (!result) throw new Error("Clôture introuvable");
    return result;
  };
  for (const e of d.entries) {
    // Unbilled work up to the end of the period (earlier months that were not billed remain due).
    if (!e.client_id || !e.billable || e.invoiced || e.date > end) continue;
    const h = (e.duration_minutes || 0) / 60, v = h * (e.hourly_rate || 0), r = row(billingClientId(e.client_id, d.clients ?? []));
    if (e.approval_status === "approved") { r.approvedHours += h; r.approvedValue += v; }
    else { r.pendingHours += h; r.pendingValue += v; }
  }
  for (const x of d.expenses) {
    if (!x.client_id || !x.rebillable || x.invoiced || x.expense_date > end) continue;
    row(billingClientId(x.client_id, d.clients ?? [])).expenses += Number(x.amount) * (1 + Number(x.markup_percent || 0) / 100);
  }
  for (const f of d.fees) if (isFlatFeeDue(f, period)) row(billingClientId(f.client_id, d.clients ?? [])).flatFees += Number(f.amount);
  for (const i of d.invoices) {
    if (i.status === "cancelled") continue;
    if (i.invoice_kind === "advance" && i.status !== "draft") {
      if (i.issue_date.startsWith(period)) row(i.client_id).advancesInvoiced += Number(i.subtotal);
    }
    if (i.status !== "draft" && i.issue_date.startsWith(period)) row(i.client_id).invoicedInMonth += Number(i.subtotal);
  }
  for (const a of openAdvanceInvoices(d.invoices, d.advanceUsed)) row(a.client_id).openAdvances += a.remaining;
  return [...rows.values()].map((r) => {
    const gross = r.approvedValue + r.expenses + r.flatFees;
    return {
      ...r,
      approvedHours: r2(r.approvedHours), approvedValue: r2(r.approvedValue), pendingHours: r2(r.pendingHours), pendingValue: r2(r.pendingValue),
      expenses: r2(r.expenses), flatFees: r2(r.flatFees), advancesInvoiced: r2(r.advancesInvoiced), openAdvances: r2(r.openAdvances), invoicedInMonth: r2(r.invoicedInMonth),
      balance: r2(Math.max(0, gross - r.openAdvances)),
    };
  });
}
