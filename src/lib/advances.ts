// Advance (acompte) invoices are deducted from the final invoice as negative lines.
// A deduction never pushes the final invoice below zero: the excess needs a credit note.

export interface AdvanceInvoice { id: string; invoice_number: string; subtotal: number; vat_amount: number }
export interface DeductionLine {
  description: string; quantity: number; unit_price: number; vat_rate: number; line_total: number;
  is_advance_deduction: true; advance_origin_id: string;
}

const r2 = (n: number) => Math.round(n * 100) / 100;

export function advanceDeductions(finalSubtotal: number, advances: AdvanceInvoice[]): { lines: DeductionLine[]; excess: number } {
  let room = Math.max(0, r2(finalSubtotal));
  let excess = 0;
  const lines: DeductionLine[] = [];
  for (const a of advances) {
    const base = r2(Number(a.subtotal));
    const rate = base > 0 ? r2((Number(a.vat_amount) / base) * 100) : 0;
    const used = Math.min(base, room);
    excess = r2(excess + base - used);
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
