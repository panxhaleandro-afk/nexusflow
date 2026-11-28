// Safe parser for Belgian periodic VAT declaration XML (Intervat VATConsignment
// and accounting-software exports). Pure string scanning: no DOM, no entity
// expansion, so DOCTYPE/ENTITY (XXE) payloads are rejected outright.

export interface ParsedVatXml {
  vatNumber: string | null;
  year: number | null;
  month: number | null;
  quarter: number | null;
  case71: number;
  case72: number;
  ogm: string | null;
  declarantName: string | null;
  spfIban: string | null;
  spfBic: string | null;
}

export class UnsafeXmlError extends Error {}

const MAX_XML_BYTES = 2_000_000;

function num(v: string | undefined | null): number {
  if (!v) return 0;
  const n = Number(v.trim().replace(/\s/g, "").replace(",", "."));
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0;
}

function tag(xml: string, name: string): string | null {
  const m = xml.match(new RegExp(`<(?:[\\w-]+:)?${name}\\b[^>]*>([^<]*)</(?:[\\w-]+:)?${name}>`, "i"));
  return m ? m[1].trim() : null;
}

function grid(xml: string, n: number): number {
  // Intervat: <ns2:Amount GridNumber="71">123.45</ns2:Amount>
  const a = xml.match(new RegExp(`<(?:[\\w-]+:)?Amount\\b[^>]*GridNumber\\s*=\\s*["']${n}["'][^>]*>([^<]*)<`, "i"));
  if (a) return num(a[1]);
  // Accounting exports: <Grid71>, <Case71>, <Vak71>, <Grille71>
  for (const p of ["Grid", "Case", "Vak", "Grille", "Box"]) {
    const v = tag(xml, `${p}_?${n}`);
    if (v !== null) return num(v);
  }
  return 0;
}

export function parseVatXml(xml: string): ParsedVatXml {
  if (xml.length > MAX_XML_BYTES) throw new UnsafeXmlError("Fichier XML trop volumineux");
  if (/<!DOCTYPE|<!ENTITY/i.test(xml)) throw new UnsafeXmlError("XML refusé : DOCTYPE/ENTITY interdits");
  if (!/<[\w:-]+/.test(xml)) throw new UnsafeXmlError("Ce fichier n'est pas un XML valide");

  const vatRaw = tag(xml, "VATNumber") ?? tag(xml, "VatNumber") ?? tag(xml, "BTWNummer");
  const year = tag(xml, "Year");
  const month = tag(xml, "Month");
  const quarter = tag(xml, "Quarter");
  const ogmRaw = tag(xml, "StructuredCommunication") ?? tag(xml, "PaymentReference") ?? tag(xml, "OGM");

  return {
    vatNumber: vatRaw ? vatRaw.replace(/[^0-9]/g, "") || null : null,
    year: year ? Number(year) || null : null,
    month: month ? Number(month) || null : null,
    quarter: quarter ? Number(quarter) || null : null,
    case71: grid(xml, 71),
    case72: grid(xml, 72),
    ogm: ogmRaw ? ogmRaw.replace(/[^0-9]/g, "") || null : null,
    declarantName: tag(xml, "Name"),
    spfIban: (tag(xml, "IBAN") ?? tag(xml, "BankAccount"))?.replace(/\s/g, "").toUpperCase() || null,
    spfBic: tag(xml, "BIC")?.trim().toUpperCase() || null,
  };
}
