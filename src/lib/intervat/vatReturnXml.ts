/**
 * Generates Intervat-compatible periodic VAT return XML.
 * Based on the official Belgian periodic VAT declaration schema.
 *
 * Architecture: Pure function (data → XML string).
 * Today: download as .vat file. Tomorrow: POST to Intervat API.
 */
import type { VatReturnData } from "./types";

function escapeXml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function formatAmount(n: number): string {
  return n.toFixed(2);
}

/**
 * Generate a periodic VAT return XML string conforming to the
 * Intervat VATConsignment schema.
 */
export function generateVatReturnXml(data: VatReturnData): string {
  const vatNum = data.declarantVatNumber.replace(/[^0-9]/g, "");

  // Build grid data lines
  const gridLines = data.gridCases
    .filter((gc) => gc.amount !== 0)
    .map(
      (gc) =>
        `        <ns2:Amount GridNumber="${gc.caseNumber}">${formatAmount(gc.amount)}</ns2:Amount>`
    )
    .join("\n");

  // Period element
  let periodElement: string;
  if (data.frequency === "monthly") {
    periodElement = `<ns2:Month>${String(data.periodNumber).padStart(2, "0")}</ns2:Month>`;
  } else {
    periodElement = `<ns2:Quarter>${data.periodNumber}</ns2:Quarter>`;
  }

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<ns2:VATConsignment xmlns="urn:ec.europa.eu:taxud:fiscalis:vatreturn:v1"
  xmlns:ns2="http://www.minfin.fgov.be/VATConsignment"
  VATConsignmentVersion="1.3">
  <ns2:Representative>
    <ns2:RepresentativeID identificationType="NVAT" issuedBy="BE">${vatNum}</ns2:RepresentativeID>
  </ns2:Representative>
  <ns2:VATDeclaration SequenceNumber="1" DeclarantReference="${escapeXml(data.declarantName || vatNum)}">
    <ns2:Declarant>
      <ns2:VATNumber>${vatNum}</ns2:VATNumber>
      ${data.declarantName ? `<ns2:Name>${escapeXml(data.declarantName)}</ns2:Name>` : ""}
      ${data.email ? `<ns2:Email>${escapeXml(data.email)}</ns2:Email>` : ""}
      ${data.phone ? `<ns2:Phone>${escapeXml(data.phone)}</ns2:Phone>` : ""}
    </ns2:Declarant>
    <ns2:Period>
      <ns2:Year>${data.year}</ns2:Year>
      ${periodElement}
    </ns2:Period>
    <ns2:Data>
${gridLines}
    </ns2:Data>
    ${data.askRestitution ? "<ns2:ClientListingNihil>NO</ns2:ClientListingNihil>" : ""}
    ${data.askRestitution ? "<ns2:Ask Restitution=\"YES\"/>" : ""}
  </ns2:VATDeclaration>
</ns2:VATConsignment>`;

  return xml;
}

/** Download the VAT return as a .vat file */
export function downloadVatReturnFile(data: VatReturnData): void {
  const xml = generateVatReturnXml(data);
  const blob = new Blob([xml], { type: "application/xml" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  const periodLabel =
    data.frequency === "monthly"
      ? `M${String(data.periodNumber).padStart(2, "0")}`
      : `Q${data.periodNumber}`;
  a.download = `VAT_${data.declarantVatNumber}_${data.year}_${periodLabel}.vat`;
  a.click();
  URL.revokeObjectURL(url);
}
