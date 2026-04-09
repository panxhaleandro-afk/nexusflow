import { generateInvoicePdf } from "./generateInvoicePdf";

interface POLine {
  description: string;
  quantity: number;
  unit_price: number;
  vat_rate: number;
  line_total: number;
}

interface POData {
  po_number: string;
  issue_date: string;
  validity_date: string | null;
  subtotal: number;
  vat_amount: number;
  total: number;
  notes: string | null;
  clients: {
    company_name: string;
    vat_number: string | null;
    address: string | null;
    postal_code: string | null;
    city: string | null;
  } | null;
  purchase_order_lines: POLine[];
}

export async function generatePurchaseOrderPdf(po: POData, seller?: any) {
  // Reuse the invoice PDF generator with adapted data
  await generateInvoicePdf(
    {
      invoice_number: po.po_number,
      issue_date: po.issue_date,
      due_date: po.validity_date,
      subtotal: po.subtotal,
      vat_amount: po.vat_amount,
      total: po.total,
      notes: po.notes,
      peppol_id: null,
      clients: po.clients,
      invoice_lines: po.purchase_order_lines,
      document_title: "BON DE COMMANDE",
    },
    seller
  );
}
