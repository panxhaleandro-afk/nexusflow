/**
 * Intervat XML export — shared types.
 * These interfaces represent the internal data that gets mapped
 * to official Intervat XML schemas.
 */

/** A single VAT return grid case (e.g. case 01, 54, 71, etc.) */
export interface VatGridCase {
  /** Grid case number, e.g. "00", "01", "54", "71", "72" */
  caseNumber: string;
  /** Amount in EUR (positive) */
  amount: number;
}

/** Data needed to generate a periodic VAT return XML (.vat file) */
export interface VatReturnData {
  /** Declarant VAT number without country prefix, e.g. "0123456789" */
  declarantVatNumber: string;
  /** Period: YYYY-MM for monthly, YYYY-QX for quarterly */
  period: string;
  /** "monthly" | "quarterly" */
  frequency: "monthly" | "quarterly";
  /** Year of the return */
  year: number;
  /** Month (1-12) or quarter (1-4) */
  periodNumber: number;
  /** Grid cases with amounts */
  gridCases: VatGridCase[];
  /** Optional: name of the declarant company */
  declarantName?: string;
  /** Optional: ask for restitution (true = yes) */
  askRestitution?: boolean;
  /** Optional: declarant email */
  email?: string;
  /** Optional: declarant phone */
  phone?: string;
}

/** A single client entry in the annual client listing */
export interface ClientListingEntry {
  /** Client VAT number (with country prefix, e.g. "BE0123456789") */
  vatNumber: string;
  /** Turnover amount excl. VAT */
  turnoverAmount: number;
  /** VAT amount charged */
  vatAmount: number;
}

/** Data needed to generate an annual client listing XML */
export interface ClientListingData {
  /** Declarant VAT number without country prefix */
  declarantVatNumber: string;
  /** Declarant company name */
  declarantName: string;
  /** Listing year */
  year: number;
  /** Client entries */
  clients: ClientListingEntry[];
  /** Optional comment */
  comment?: string;
}

export interface IntervatExportOptions {
  /** Whether to include a BOM for Excel compatibility */
  includeBom?: boolean;
  /** Version of the XML schema to target */
  schemaVersion?: string;
}
