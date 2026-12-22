// Advance (acompte) invoices are deducted from the final invoice as negative lines.
// A deduction never pushes the final invoice below zero: the excess needs a credit note.

/** `remaining` is what earlier invoices have left of the advance (excl. VAT); without it the advance is unused. */
export interface AdvanceInvoice { id: string; invoice_number: string; subtotal: number; vat_amount: number; remaining?: number }
export interface DeductionLine {
  description: string; quantity: number; unit_price: number; vat_rate: number; line_total: number;
  is_advance_deduction: true; advance_origin_id: string;
}

const r2 = (n: number) => Math.round(n * 100) / 100;

export const ADVANCE_USAGE_SELECT = "advance_origin_id, line_total, invoices!invoice_lines_invoice_id_fkey!inner(status)";
export interface AdvanceUsageLine { advance_origin_id: string | null; line_total: number | string; invoices: { status: string } | null }

/** Amount already deducted per advance; a cancelled invoice gives its deduction back. */
export function advanceUsage(lines: AdvanceUsageLine[]): Record<string, number> {
  const used: Record<string, number> = {};
  for (const l of lines) {
    if (!l.advance_origin_id || l.invoices?.status === "cancelled") continue;
    used[l.advance_origin_id] = r2((used[l.advance_origin_id] ?? 0) - Number(l.line_total));
  }
  return used;
}

/** Issued advances with something left to deduct. */
export function openAdvanceInvoices<T extends { id: string; status: string; subtotal: number | string; invoice_kind?: string | null }>(invoices: T[], used: Record<string, number>): (T & { remaining: number })[] {
  return invoices
    .filter((i) => i.invoice_kind === "advance" && i.status !== "draft" && i.status !== "cancelled")
    .map((i) => ({ ...i, remaining: r2(Number(i.subtotal) - (used[i.id] ?? 0)) }))
    .filter((i) => i.remaining > 0);
}

export function advanceDeductions(finalSubtotal: number, advances: AdvanceInvoice[]): { lines: DeductionLine[]; excess: number } {
  let room = Math.max(0, r2(finalSubtotal));
  let excess = 0;
  const lines: DeductionLine[] = [];
  for (const a of advances) {
    const base = r2(Number(a.subtotal));
    const rate = base > 0 ? r2((Number(a.vat_amount) / base) * 100) : 0;
    const available = a.remaining ?? base;
    const used = Math.min(available, room);
    excess = r2(excess + available - used);
    room = r2(room - used);
    if (used > 0) {
      lines.push({
        description: `Déduction acompte facture ${a.invoice_number}`,
        quantity: 1, unit_price: -used, vat_rate: rate, line_total: -used,
        is_advance_deduction: true, advance_origin_id: a.id,
      });
    }
  }
  return { lines, excess };
}
