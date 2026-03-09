import { generateInvoicePdf } from "./generateInvoicePdf";

interface CreditNoteLine {
  description: string;
  quantity: number;
  unit_price: number;
  vat_rate: number;
  line_total: number;
}

interface CreditNoteData {
  credit_note_number: string;
  issue_date: string;
  reason: string | null;
  subtotal: number;
  vat_amount: number;
  total: number;
  original_invoice_number: string;
  clients: {
    company_name: string;
    vat_number: string | null;
    address: string | null;
    postal_code: string | null;
    city: string | null;
  } | null;
  credit_note_lines: CreditNoteLine[];
}

/**
 * Generate a credit note PDF reusing the invoice PDF generator.
 * Maps credit note data to the invoice format, adding a reference note.
 */
export async function generateCreditNotePdf(
  creditNote: CreditNoteData,
  seller?: any
): Promise<void> {
  const invoiceData = {
    invoice_number: creditNote.credit_note_number,
    issue_date: creditNote.issue_date,
    due_date: null,
    subtotal: creditNote.subtotal,
    vat_amount: creditNote.vat_amount,
    total: creditNote.total,
    notes: [
      `Réf. facture d'origine : ${creditNote.original_invoice_number}`,
      creditNote.reason ? `Motif : ${creditNote.reason}` : null,
    ]
      .filter(Boolean)
      .join("\n"),
    peppol_id: null,
    clients: creditNote.clients,
    invoice_lines: creditNote.credit_note_lines,
    document_title: "NOTE DE CRÉDIT",
  };

  await generateInvoicePdf(invoiceData, seller);
}
