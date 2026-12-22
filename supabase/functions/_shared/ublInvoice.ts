import type { UblInvoiceData, UblInvoiceLine, UblParty } from "./ublTypes.ts";
import { belgianEnterpriseNumber } from "./peppolIds.ts";

/**
 * Peppol BIS Billing 3.0 invoice, used by the send function and the browser export.
 * Checked with the official UBL 2.1 schema, EN 16931 and Peppol rules (files written by
 * src/test/ubl-invoice.test.ts when UBL_OUT is set).
 */

// Codes and wording recommended for Belgium: efacture.belgium.be, e-facturation scénario 9 (25/02/2026).
export const ZERO_VAT_REASONS = {
  exempt: { code: "E", label: "Exemption (art. 44 CTVA)", text: "Exempté de TVA (art. 44 CTVA)" },
  small_business: { code: "E", label: "Franchise des petites entreprises", text: "Régime particulier de franchise des petites entreprises (art. 56bis CTVA)" },
  disbursement: { code: "E", label: "Débours / avances refacturées", text: "Avances refacturées (art. 28, 5°, CTVA)" },
  outside_belgium: { code: "E", label: "Service non soumis à la TVA belge (hors UE)", text: "Prestation non soumise à la TVA belge (art. 21, § 2, CTVA)" },
  reverse_charge: { code: "AE", label: "Autoliquidation (cocontractant belge)", text: "Autoliquidation" },
  intra_eu: { code: "K", label: "Opération intracommunautaire", text: "Opération intracommunautaire" },
  export: { code: "G", label: "Exportation hors UE", text: "Exportation hors Union européenne (art. 39 CTVA)" },
  zero_rate: { code: "Z", label: "Taux zéro prévu par la loi", text: "" },
} as const;
export type ZeroVatReason = keyof typeof ZERO_VAT_REASONS;

const REVERSE_CHARGE_NOTE = "Autoliquidation. En l'absence de contestation écrite dans un délai d'un mois à compter de la réception de la facture, le client est réputé reconnaître qu'il est un assujetti tenu de déposer des déclarations périodiques. Si cette condition n'est pas remplie, le client est responsable du paiement de la taxe, des intérêts et des amendes dus au titre de cette condition.";
const EU = new Set("AT BE BG CY CZ DE DK EE ES FI FR GR HR HU IE IT LT LU LV MT NL PL PT RO SE SI SK".split(" "));

const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
let names: Map<string, string> | null = null;
function countryNames(): Map<string, string> {
  if (names) return names;
  names = new Map([["uk", "GB"], ["el", "GR"]]);
  const letters = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"];
  for (const language of ["fr", "nl", "en", "de", "sq"]) {
    const display = new Intl.DisplayNames([language], { type: "region", fallback: "none" });
    for (const a of letters) for (const b of letters) {
      const name = display.of(a + b);
      if (name && !names.has(plain(name))) names.set(plain(name), a + b);
    }
  }
  return names;
}
const isCountry = (code: string) => /^[A-Z]{2}$/.test(code) && [...countryNames().values()].includes(code);

/** ISO country code from the free-text country, else from the VAT number, else Belgium. */
export function countryCode(country: string | null | undefined, vat: string | null | undefined): string {
  const text = plain(country ?? "");
  if (text) {
    const code = countryNames().get(text) ?? (isCountry(text.toUpperCase()) ? text.toUpperCase() : null);
    if (!code) throw new Error(`Pays inconnu : « ${country} ». Corrigez-le sur la fiche.`);
    return code;
  }
  const prefix = (vat ?? "").trim().slice(0, 2).toUpperCase().replace("EL", "GR");
  return isCountry(prefix) ? prefix : "BE";
}

/** Only what the client's country already tells; a Belgian client at 0% always needs a choice. */
export function suggestedZeroVatReason(client: { country?: string | null; vat_number?: string | null }): ZeroVatReason | null {
  const country = countryCode(client.country, client.vat_number);
  if (country === "BE") return null;
  if (!EU.has(country)) return "outside_belgium";
  return client.vat_number ? "intra_eu" : null;
}

function normalizedVat(vat: string | null | undefined, country: string): string | null {
  const compact = (vat ?? "").replace(/[\s.\-/]/g, "").toUpperCase();
  if (!compact) return null;
  if (country === "BE") return `BE${belgianEnterpriseNumber(compact) ?? compact.replace(/^BE/, "")}`;
  return /^[A-Z]{2}/.test(compact) ? compact : `${country}${compact}`;
}

// deno-lint-ignore no-explicit-any
type Row = Record<string, any>;

function party(row: Row, participantId: string | null | undefined): UblParty {
  const country = countryCode(row.country, row.vat_number);
  const number = country === "BE" ? belgianEnterpriseNumber(row.company_number) ?? belgianEnterpriseNumber(row.vat_number) : null;
  return {
    name: row.company_name || "", vatNumber: normalizedVat(row.vat_number, country),
    peppolEndpointId: participantId || (number ? `0208:${number}` : null),
    address: row.address, postalCode: row.postal_code, city: row.city, countryCode: country, email: row.email, phone: row.phone,
  };
}

export function invoiceToUbl(inv: Row, client: Row, profile: Row): UblInvoiceData {
  return {
    invoiceNumber: inv.invoice_number, issueDate: inv.issue_date, dueDate: inv.due_date,
    supplier: party(profile, profile.peppol_sender_id),
    customer: party({ ...client, email: null, phone: null }, client.peppol_participant_id || client.peppol_endpoint_id),
    lines: (inv.invoice_lines ?? []).map((l: Row, i: number) => ({
      id: l.id ?? String(i + 1), description: l.description, quantity: Number(l.quantity), unitCode: l.time_entry_id ? "HUR" : "C62",
      unitPrice: Number(l.unit_price), vatRate: Number(l.vat_rate ?? 0), lineTotal: Number(l.line_total),
    })),
    subtotal: Number(inv.subtotal), vatAmount: Number(inv.vat_amount ?? 0), total: Number(inv.total),
    notes: inv.notes, paymentIban: profile.iban, paymentBic: profile.bic, zeroVatReason: inv.zero_vat_reason,
  };
}

const r2 = (n: number) => (Math.sign(n) * Math.round(Math.abs(n) * 100 + 1e-6)) / 100;
const decimals = (n: number, d: number) => String(Number(n.toFixed(d)));

function totals(data: UblInvoiceData) {
  const byRate = new Map<number, number>();
  for (const l of data.lines) byRate.set(l.vatRate, r2((byRate.get(l.vatRate) ?? 0) + r2(l.lineTotal)));
  const rates = [...byRate].map(([rate, taxable]) => ({ rate, taxable, tax: r2((taxable * rate) / 100) }));
  const net = r2(rates.reduce((s, r) => s + r.taxable, 0));
  const tax = r2(rates.reduce((s, r) => s + r.tax, 0));
  // The stored total rounds the VAT once, the breakdown once per rate: the cent between them is shown as rounding.
  return { rates, net, tax, gross: r2(net + tax), rounding: r2(data.total - r2(net + tax)) };
}

/** What makes the invoice impossible to send; empty when it can be built. */
export function ublProblems(data: UblInvoiceData): string[] {
  const problems: string[] = [];
  if (data.lines.some((l) => !l.quantity && l.lineTotal)) problems.push("Une ligne a un montant mais aucune quantité");
  if (data.lines.length && Math.abs(totals(data).rounding) > 0.01 * data.lines.length + 0.001) problems.push("Le total de la facture ne correspond pas à ses lignes");
  if (data.lines.some((l) => l.vatRate === 0)) {
    const reason = ZERO_VAT_REASONS[data.zeroVatReason as ZeroVatReason];
    if (!reason) problems.push("Indiquez le motif des lignes à 0 % de TVA");
    else if ((reason.code === "AE" || reason.code === "K") && !data.customer.vatNumber) problems.push(`${reason.label} : numéro de TVA du client manquant`);
  }
  return problems;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")
  // Characters XML does not allow, e.g. from pasted text.
  // eslint-disable-next-line no-control-regex
  .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "");
const tag = (name: string, value: string | null | undefined, attributes = "") => (value?.trim() ? `<cbc:${name}${attributes}>${esc(value.trim())}</cbc:${name}>` : "");

function partyXml(role: string, p: UblParty): string {
  const [scheme, ...rest] = (p.peppolEndpointId ?? "").split(":");
  const enterprise = p.countryCode === "BE" ? belgianEnterpriseNumber(p.vatNumber) ?? (scheme === "0208" ? rest.join(":") : null) : null;
  return `  <cac:${role}><cac:Party>
    ${rest.length ? tag("EndpointID", rest.join(":"), ` schemeID="${esc(scheme)}"`) : ""}
    <cac:PartyName>${tag("Name", p.name)}</cac:PartyName>
    <cac:PostalAddress>${tag("StreetName", p.address)}${tag("CityName", p.city)}${tag("PostalZone", p.postalCode)}<cac:Country>${tag("IdentificationCode", p.countryCode || "BE")}</cac:Country></cac:PostalAddress>
    ${p.vatNumber ? `<cac:PartyTaxScheme>${tag("CompanyID", p.vatNumber)}<cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme></cac:PartyTaxScheme>` : ""}
    <cac:PartyLegalEntity>${tag("RegistrationName", p.name)}${tag("CompanyID", enterprise, ' schemeID="0208"')}</cac:PartyLegalEntity>
    ${p.email?.trim() || p.phone?.trim() ? `<cac:Contact>${tag("Telephone", p.phone)}${tag("ElectronicMail", p.email)}</cac:Contact>` : ""}
  </cac:Party></cac:${role}>`;
}

function lineXml(l: UblInvoiceLine, i: number, currency: string, category: (rate: number) => string): string {
  let quantity = l.quantity;
  let price = l.unitPrice;
  // Peppol recalculates quantity x price; older lines keep a rounded quantity, so their price follows from the amount.
  if (quantity && Math.abs(quantity * price - l.lineTotal) > 0.015) price = l.lineTotal / quantity;
  // A price may not be negative: deductions become a negative quantity.
  if (price < 0) { price = -price; quantity = -quantity; }
  return `  <cac:InvoiceLine>
    <cbc:ID>${i + 1}</cbc:ID>
    <cbc:InvoicedQuantity unitCode="${l.unitCode || "C62"}">${decimals(quantity, 4)}</cbc:InvoicedQuantity>
    <cbc:LineExtensionAmount currencyID="${currency}">${r2(l.lineTotal).toFixed(2)}</cbc:LineExtensionAmount>
    <cac:Item>${tag("Name", l.description)}<cac:ClassifiedTaxCategory><cbc:ID>${category(l.vatRate)}</cbc:ID><cbc:Percent>${l.vatRate}</cbc:Percent><cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme></cac:ClassifiedTaxCategory></cac:Item>
    <cac:Price><cbc:PriceAmount currencyID="${currency}">${decimals(price, 6)}</cbc:PriceAmount></cac:Price>
  </cac:InvoiceLine>`;
}

export function buildUblInvoice(data: UblInvoiceData): string {
  const problems = ublProblems(data);
  if (problems.length) throw new Error(problems.join(" • "));
  const cur = data.currency || "EUR";
  // One reason per invoice: a mix, such as exempt fees and disbursements, needs a reason per line first.
  const zero = ZERO_VAT_REASONS[data.zeroVatReason as ZeroVatReason];
  const category = (rate: number) => (rate === 0 ? zero.code : "S");
  const hasZero = data.lines.some((l) => l.vatRate === 0);
  const t = totals(data);
  const amount = (name: string, n: number) => `<cbc:${name} currencyID="${cur}">${n.toFixed(2)}</cbc:${name}>`;
  // Peppol accepts a single note.
  const note = [data.notes?.trim(), hasZero && zero.code === "AE" ? REVERSE_CHARGE_NOTE : ""].filter(Boolean).join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<Invoice xmlns="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2"
  xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2"
  xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2">
  <cbc:CustomizationID>urn:cen.eu:en16931:2017#compliant#urn:fdc:peppol.eu:2017:poacc:billing:3.0</cbc:CustomizationID>
  <cbc:ProfileID>urn:fdc:peppol.eu:2017:poacc:billing:01:1.0</cbc:ProfileID>
  ${tag("ID", data.invoiceNumber)}
  ${tag("IssueDate", data.issueDate)}
  ${tag("DueDate", data.dueDate)}
  <cbc:InvoiceTypeCode>380</cbc:InvoiceTypeCode>
  ${tag("Note", note)}
  <cbc:DocumentCurrencyCode>${cur}</cbc:DocumentCurrencyCode>
  ${tag("BuyerReference", data.invoiceNumber)}
${partyXml("AccountingSupplierParty", data.supplier)}
${partyXml("AccountingCustomerParty", data.customer)}
  ${hasZero && zero.code === "K" ? `<cac:Delivery>${tag("ActualDeliveryDate", data.issueDate)}<cac:DeliveryLocation><cac:Address><cac:Country>${tag("IdentificationCode", data.customer.countryCode)}</cac:Country></cac:Address></cac:DeliveryLocation></cac:Delivery>` : ""}
  ${data.paymentIban ? `<cac:PaymentMeans><cbc:PaymentMeansCode>30</cbc:PaymentMeansCode>${tag("PaymentID", data.invoiceNumber)}<cac:PayeeFinancialAccount>${tag("ID", data.paymentIban.replace(/\s/g, ""))}${data.paymentBic ? `<cac:FinancialInstitutionBranch>${tag("ID", data.paymentBic.replace(/\s/g, ""))}</cac:FinancialInstitutionBranch>` : ""}</cac:PayeeFinancialAccount></cac:PaymentMeans>` : ""}
  ${data.dueDate ? "" : "<cac:PaymentTerms><cbc:Note>Payable à réception</cbc:Note></cac:PaymentTerms>"}
  <cac:TaxTotal>
    ${amount("TaxAmount", t.tax)}
${t.rates.map((r) => `    <cac:TaxSubtotal>${amount("TaxableAmount", r.taxable)}${amount("TaxAmount", r.tax)}<cac:TaxCategory><cbc:ID>${category(r.rate)}</cbc:ID><cbc:Percent>${r.rate}</cbc:Percent>${r.rate === 0 ? tag("TaxExemptionReason", zero.text) : ""}<cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme></cac:TaxCategory></cac:TaxSubtotal>`).join("\n")}
  </cac:TaxTotal>
  <cac:LegalMonetaryTotal>
    ${amount("LineExtensionAmount", t.net)}
    ${amount("TaxExclusiveAmount", t.net)}
    ${amount("TaxInclusiveAmount", t.gross)}
    ${t.rounding ? amount("PayableRoundingAmount", t.rounding) : ""}
    ${amount("PayableAmount", r2(data.total))}
  </cac:LegalMonetaryTotal>
${data.lines.map((l, i) => lineXml(l, i, cur, category)).join("\n")}
</Invoice>`.replace(/^\s*\n/gm, "");
}
