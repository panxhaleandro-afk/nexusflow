/** EN 16931 / UBL 2.1 e-invoicing types, shared by the Peppol send function and the browser export. */

export interface UblParty {
  name: string;
  vatNumber?: string | null;
  /** Peppol endpoint ID, e.g. "0208:0123456789" */
  peppolEndpointId?: string | null;
  address?: string | null;
  postalCode?: string | null;
  city?: string | null;
  countryCode?: string; // ISO 3166-1 alpha-2, default "BE"
  email?: string | null;
  phone?: string | null;
}

export interface UblInvoiceLine {
  id: string;
  description: string;
  quantity: number;
  unitCode?: string; // UN/ECE Rec 20, default "C62" (unit); "HUR" for hours
  unitPrice: number;
  vatRate: number; // percentage, e.g. 21
  lineTotal: number;
}

export interface UblInvoiceData {
  invoiceNumber: string;
  issueDate: string; // YYYY-MM-DD
  dueDate?: string | null;
  /** ISO 4217 currency code */
  currency?: string; // default "EUR"
  supplier: UblParty;
  customer: UblParty;
  lines: UblInvoiceLine[];
  subtotal: number;
  vatAmount: number;
  total: number;
  notes?: string | null;
  /** Payment means: IBAN */
  paymentIban?: string | null;
  paymentBic?: string | null;
  /** Why the 0% lines carry no VAT; required as soon as there is one. */
  zeroVatReason?: string | null;
}
