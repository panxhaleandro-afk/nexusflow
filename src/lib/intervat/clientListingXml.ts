/**
 * Generates Intervat-compatible annual client listing XML.
 * Based on VatList-1.3.xsd schema.
 *
 * Architecture: Pure function (data → XML string).
 */
import type { ClientListingData } from "./types";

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
 * Generate an annual client listing XML conforming to VatList schema.
 */
export function generateClientListingXml(data: ClientListingData): string {
  const vatNum = data.declarantVatNumber.replace(/[^0-9]/g, "");

  const totalTurnover = data.clients.reduce((s, c) => s + c.turnoverAmount, 0);
  const totalVat = data.clients.reduce((s, c) => s + c.vatAmount, 0);

  const clientEntries = data.clients
    .map(
      (c, i) => `      <ns2:Client SequenceNumber="${i + 1}">
        <ns2:CompanyVATNumber issuedBy="${c.vatNumber.slice(0, 2)}">${c.vatNumber.slice(2).replace(/[^0-9]/g, "")}</ns2:CompanyVATNumber>
        <ns2:TurnOver>${formatAmount(c.turnoverAmount)}</ns2:TurnOver>
        <ns2:VATAmount>${formatAmount(c.vatAmount)}</ns2:VATAmount>
      </ns2:Client>`
    )
    .join("\n");

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<ns2:ClientListingConsignment xmlns:ns2="http://www.minfin.fgov.be/ClientListingConsignment"
  ClientListingsNbr="1">
  <ns2:Representative>
    <ns2:RepresentativeID identificationType="NVAT" issuedBy="BE">${vatNum}</ns2:RepresentativeID>
  </ns2:Representative>
  <ns2:ClientListing SequenceNumber="1" ClientsNbr="${data.clients.length}"
    DeclarantReference="${escapeXml(data.declarantName)}"
    TurnOverSum="${formatAmount(totalTurnover)}" VATAmountSum="${formatAmount(totalVat)}">
    <ns2:Declarant>
      <ns2:VATNumber>${vatNum}</ns2:VATNumber>
      <ns2:Name>${escapeXml(data.declarantName)}</ns2:Name>
    </ns2:Declarant>
    <ns2:Period>
      <ns2:Year>${data.year}</ns2:Year>
    </ns2:Period>
    ${data.comment ? `<ns2:Comment>${escapeXml(data.comment)}</ns2:Comment>` : ""}
${clientEntries}
  </ns2:ClientListing>
</ns2:ClientListingConsignment>`;

  return xml;
}

/** Download the client listing as an XML file */
export function downloadClientListingFile(data: ClientListingData): void {
  const xml = generateClientListingXml(data);
  const blob = new Blob([xml], { type: "application/xml" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `ClientListing_${data.declarantVatNumber}_${data.year}.xml`;
  a.click();
  URL.revokeObjectURL(url);
}
