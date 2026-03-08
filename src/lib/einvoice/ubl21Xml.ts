/**
 * Generates EN 16931 compliant UBL 2.1 Invoice XML.
 * Targets Peppol BIS Billing 3.0.
 *
 * Architecture: Pure function (data → XML string).
 * A future edge function can POST this to a Peppol Access Point.
 */
import type { UblInvoiceData } from "./types";

function esc(s: string | null | undefined): string {
  if (!s) return "";
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function partyXml(tag: string, p: UblInvoiceData["supplier"]): string {
  const countryCode = p.countryCode || "BE";
  const endpointScheme = p.peppolEndpointId?.startsWith("0208:") ? "0208" : "9925";
  const endpointValue = p.peppolEndpointId?.includes(":")
    ? p.peppolEndpointId.split(":").slice(1).join(":")
    : (p.vatNumber?.replace(/[^0-9]/g, "") || "");

  return `    <cac:${tag}>
      ${p.peppolEndpointId ? `<cbc:EndpointID schemeID="${endpointScheme}">${esc(endpointValue)}</cbc:EndpointID>` : ""}
      <cac:PartyName>
        <cbc:Name>${esc(p.name)}</cbc:Name>
      </cac:PartyName>
      <cac:PostalAddress>
        ${p.address ? `<cbc:StreetName>${esc(p.address)}</cbc:StreetName>` : ""}
        ${p.city ? `<cbc:CityName>${esc(p.city)}</cbc:CityName>` : ""}
        ${p.postalCode ? `<cbc:PostalZone>${esc(p.postalCode)}</cbc:PostalZone>` : ""}
        <cac:Country>
          <cbc:IdentificationCode>${countryCode}</cbc:IdentificationCode>
        </cac:Country>
      </cac:PostalAddress>
      ${p.vatNumber ? `<cac:PartyTaxScheme>
        <cbc:CompanyID>${esc(p.vatNumber)}</cbc:CompanyID>
        <cac:TaxScheme>
          <cbc:ID>VAT</cbc:ID>
        </cac:TaxScheme>
      </cac:PartyTaxScheme>` : ""}
      <cac:PartyLegalEntity>
        <cbc:RegistrationName>${esc(p.name)}</cbc:RegistrationName>
      </cac:PartyLegalEntity>
      ${p.email ? `<cac:Contact>
        <cbc:ElectronicMail>${esc(p.email)}</cbc:ElectronicMail>
      </cac:Contact>` : ""}
    </cac:${tag}>`;
}

export function generateUbl21Xml(data: UblInvoiceData): string {
  const currency = data.currency || "EUR";

  // Group lines by VAT rate for TaxTotal
  const vatByRate: Record<number, { taxable: number; tax: number }> = {};
  for (const l of data.lines) {
    if (!vatByRate[l.vatRate]) vatByRate[l.vatRate] = { taxable: 0, tax: 0 };
    vatByRate[l.vatRate].taxable += l.lineTotal;
    vatByRate[l.vatRate].tax += l.lineTotal * (l.vatRate / 100);
  }

  const taxSubtotals = Object.entries(vatByRate)
    .map(
      ([rate, { taxable, tax }]) => `      <cac:TaxSubtotal>
        <cbc:TaxableAmount currencyID="${currency}">${taxable.toFixed(2)}</cbc:TaxableAmount>
        <cbc:TaxAmount currencyID="${currency}">${tax.toFixed(2)}</cbc:TaxAmount>
        <cac:TaxCategory>
          <cbc:ID>S</cbc:ID>
          <cbc:Percent>${rate}</cbc:Percent>
          <cac:TaxScheme>
            <cbc:ID>VAT</cbc:ID>
          </cac:TaxScheme>
        </cac:TaxCategory>
      </cac:TaxSubtotal>`
    )
    .join("\n");

  const invoiceLines = data.lines
    .map(
      (l, i) => `    <cac:InvoiceLine>
      <cbc:ID>${i + 1}</cbc:ID>
      <cbc:InvoicedQuantity unitCode="${l.unitCode || "HUR"}">${l.quantity.toFixed(2)}</cbc:InvoicedQuantity>
      <cbc:LineExtensionAmount currencyID="${currency}">${l.lineTotal.toFixed(2)}</cbc:LineExtensionAmount>
      <cac:Item>
        <cbc:Name>${esc(l.description)}</cbc:Name>
        <cac:ClassifiedTaxCategory>
          <cbc:ID>S</cbc:ID>
          <cbc:Percent>${l.vatRate}</cbc:Percent>
          <cac:TaxScheme>
            <cbc:ID>VAT</cbc:ID>
          </cac:TaxScheme>
        </cac:ClassifiedTaxCategory>
      </cac:Item>
      <cac:Price>
        <cbc:PriceAmount currencyID="${currency}">${l.unitPrice.toFixed(2)}</cbc:PriceAmount>
      </cac:Price>
    </cac:InvoiceLine>`
    )
    .join("\n");

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<Invoice xmlns="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2"
  xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2"
  xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2">
  <cbc:CustomizationID>urn:cen.eu:en16931:2017#compliant#urn:fdc:peppol.eu:2017:poacc:billing:3.0</cbc:CustomizationID>
  <cbc:ProfileID>urn:fdc:peppol.eu:2017:poacc:billing:01:1.0</cbc:ProfileID>
  <cbc:ID>${esc(data.invoiceNumber)}</cbc:ID>
  <cbc:IssueDate>${data.issueDate}</cbc:IssueDate>
  ${data.dueDate ? `<cbc:DueDate>${data.dueDate}</cbc:DueDate>` : ""}
  <cbc:InvoiceTypeCode>380</cbc:InvoiceTypeCode>
  ${data.notes ? `<cbc:Note>${esc(data.notes)}</cbc:Note>` : ""}
  <cbc:DocumentCurrencyCode>${currency}</cbc:DocumentCurrencyCode>
  <cac:AccountingSupplierParty>
${partyXml("Party", data.supplier)}
  </cac:AccountingSupplierParty>
  <cac:AccountingCustomerParty>
${partyXml("Party", data.customer)}
  </cac:AccountingCustomerParty>
  ${data.paymentIban ? `<cac:PaymentMeans>
    <cbc:PaymentMeansCode>30</cbc:PaymentMeansCode>
    <cac:PayeeFinancialAccount>
      <cbc:ID>${esc(data.paymentIban)}</cbc:ID>
      ${data.paymentBic ? `<cac:FinancialInstitutionBranch>
        <cbc:ID>${esc(data.paymentBic)}</cbc:ID>
      </cac:FinancialInstitutionBranch>` : ""}
    </cac:PayeeFinancialAccount>
  </cac:PaymentMeans>` : ""}
  <cac:TaxTotal>
    <cbc:TaxAmount currencyID="${currency}">${data.vatAmount.toFixed(2)}</cbc:TaxAmount>
${taxSubtotals}
  </cac:TaxTotal>
  <cac:LegalMonetaryTotal>
    <cbc:LineExtensionAmount currencyID="${currency}">${data.subtotal.toFixed(2)}</cbc:LineExtensionAmount>
    <cbc:TaxExclusiveAmount currencyID="${currency}">${data.subtotal.toFixed(2)}</cbc:TaxExclusiveAmount>
    <cbc:TaxInclusiveAmount currencyID="${currency}">${data.total.toFixed(2)}</cbc:TaxInclusiveAmount>
    <cbc:PayableAmount currencyID="${currency}">${data.total.toFixed(2)}</cbc:PayableAmount>
  </cac:LegalMonetaryTotal>
${invoiceLines}
</Invoice>`;

  return xml;
}

/** Download the UBL XML as a file */
export function downloadUblXml(data: UblInvoiceData): void {
  const xml = generateUbl21Xml(data);
  const blob = new Blob([xml], { type: "application/xml" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${data.invoiceNumber}_UBL.xml`;
  a.click();
  URL.revokeObjectURL(url);
}
