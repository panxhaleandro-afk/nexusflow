// @vitest-environment node
import { describe, expect, it } from "vitest";
import { mkdirSync, writeFileSync } from "node:fs";
import { buildUblInvoice, countryCode, invoiceToUbl, suggestedZeroVatReason, ZERO_VAT_REASONS } from "../../supabase/functions/_shared/ublInvoice";
import { validateUblData } from "@/lib/einvoice/validateUbl";

const profile = { company_name: "Fiduciaire & Co", vat_number: "BE 0202.239.951", address: "Rue de la Loi 16", postal_code: "1000", city: "Bruxelles", country: "Belgium", iban: "BE68 5390 0754 7034", bic: null, email: "info@example.be", phone: null };
const client = { company_name: "Client SRL", vat_number: "BE0403170701", company_number: "0403.170.701", address: "Meir 1", postal_code: "2000", city: "Antwerpen", country: "Belgium" };
const line = (description: string, quantity: number, unit_price: number, vat_rate: number, line_total: number, extra = {}) => ({ description, quantity, unit_price, vat_rate, line_total, ...extra });
const invoice = (lines: ReturnType<typeof line>[], total: number, extra = {}) => {
  const subtotal = Number(lines.reduce((s, l) => s + l.line_total, 0).toFixed(2));
  return { invoice_number: "2026-012", issue_date: "2026-12-22", due_date: "2027-01-21", subtotal, vat_amount: Number((total - subtotal).toFixed(2)), total, notes: null, invoice_lines: lines, ...extra };
};
const xmlOf = (inv: ReturnType<typeof invoice>, c = client) => {
  const xml = buildUblInvoice(invoiceToUbl(inv, c, profile));
  // UBL_OUT=dir keeps the files, to run the official XSD and Schematron rules on them.
  if (process.env.UBL_OUT) { mkdirSync(process.env.UBL_OUT, { recursive: true }); writeFileSync(`${process.env.UBL_OUT}/${expect.getState().currentTestName?.replace(/\W+/g, "_").slice(-70)}.xml`, xml); }
  return xml;
};
const squash = (xml: string) => xml.replace(/>\s+</g, "><");

describe("Peppol invoice XML", () => {
  it("has a VAT breakdown per rate and both addresses", () => {
    const xml = squash(xmlOf(invoice([line("Conseil", 1.5, 100, 21, 150, { time_entry_id: "t" }), line("Livre", 1, 50, 6, 50)], 234.5)));
    expect(xml).toContain('<cac:TaxTotal><cbc:TaxAmount currencyID="EUR">34.50</cbc:TaxAmount>');
    expect(xml).toContain('<cbc:TaxableAmount currencyID="EUR">150.00</cbc:TaxableAmount><cbc:TaxAmount currencyID="EUR">31.50</cbc:TaxAmount>');
    expect(xml).toContain('<cbc:TaxableAmount currencyID="EUR">50.00</cbc:TaxableAmount><cbc:TaxAmount currencyID="EUR">3.00</cbc:TaxAmount>');
    expect(xml).toContain("<cbc:StreetName>Rue de la Loi 16</cbc:StreetName><cbc:CityName>Bruxelles</cbc:CityName><cbc:PostalZone>1000</cbc:PostalZone>");
    expect(xml).toContain("<cbc:StreetName>Meir 1</cbc:StreetName><cbc:CityName>Antwerpen</cbc:CityName><cbc:PostalZone>2000</cbc:PostalZone>");
    expect(xml).toContain('<cbc:EndpointID schemeID="0208">0202239951</cbc:EndpointID>');
    expect(xml).toContain('<cbc:InvoicedQuantity unitCode="HUR">1.5</cbc:InvoicedQuantity>');
    expect(xml).toContain("Fiduciaire &amp; Co");
  });

  // Codes recommended by the Belgian government, e-invoicing scenario 9 (25/02/2026).
  it.each([["exempt", "E"], ["small_business", "E"], ["disbursement", "E"], ["outside_belgium", "E"], ["reverse_charge", "AE"], ["zero_rate", "Z"]])("maps 0%% because of %s to %s", (reason, code) => {
    const xml = squash(xmlOf(invoice([line("Prestation", 1, 100, 0, 100)], 100, { zero_vat_reason: reason })));
    expect(xml.match(new RegExp(`<cbc:ID>${code}</cbc:ID><cbc:Percent>0</cbc:Percent>`, "g"))).toHaveLength(2);
    expect(xml).not.toContain("<cbc:ID>S</cbc:ID>");
    expect(xml.includes("Autoliquidation. ")).toBe(reason === "reverse_charge");
  });
  it.each([["intra_eu", "K", { ...client, vat_number: "FR40303265045", company_number: null, country: "France", peppol_participant_id: "9957:FR40303265045" }], ["export", "G", { ...client, vat_number: null, company_number: null, country: "Albanie", peppol_participant_id: "0088:5412345000013" }]] as const)("maps %s to %s for a foreign client", (reason, code, c) => {
    const xml = squash(xmlOf(invoice([line("Prestation", 1, 100, 0, 100)], 100, { zero_vat_reason: reason }), c as unknown as typeof client));
    expect(xml).toContain(`<cbc:ID>${code}</cbc:ID>`);
  });
  it("mixes taxed work with costs passed on at 0%", () => {
    const xml = squash(xmlOf(invoice([line("Conseil", 1, 200, 21, 200), line("Frais de greffe", 1, 350, 0, 350)], 592, { zero_vat_reason: "disbursement" })));
    expect(xml).toContain("<cbc:TaxExemptionReason>Avances refacturées (art. 28, 5°, CTVA)</cbc:TaxExemptionReason>");
  });
  it("refuses 0% without a reason instead of guessing", () => {
    const inv = invoice([line("Prestation", 1, 100, 0, 100)], 100);
    expect(() => xmlOf(inv)).toThrow("motif");
    expect(validateUblData(invoiceToUbl(inv, client, profile)).errors.join()).toContain("motif");
  });

  it("writes an advance deduction as a negative quantity, because a price may not be negative", () => {
    const inv = invoice([line("Conseil", 10, 100, 21, 1000), line("Déduction acompte", 1, -400, 21, -400)], 726);
    const xml = squash(xmlOf(inv));
    expect(xml).toContain('<cbc:InvoicedQuantity unitCode="C62">-1</cbc:InvoicedQuantity><cbc:LineExtensionAmount currencyID="EUR">-400.00</cbc:LineExtensionAmount>');
    expect(xml).toContain('<cbc:PriceAmount currencyID="EUR">400</cbc:PriceAmount>');
    expect(validateUblData(invoiceToUbl(inv, client, profile)).errors).toEqual([]);
  });
  it("shows the cent that rounding per rate adds, so the amount to pay stays the invoice total", () => {
    // 21% of 0.02 = 0.0042 and 6% of 0.10 = 0.006: 0.00 + 0.01 per rate, 0.01 together; 12% of 0.04 = 0.0048 tips the sum to 0.015 -> 0.02.
    const xml = squash(xmlOf(invoice([line("a", 1, 0.02, 21, 0.02), line("b", 1, 0.1, 6, 0.1), line("c", 1, 0.04, 12, 0.04)], 0.18)));
    expect(xml).toContain('<cbc:PayableRoundingAmount currencyID="EUR">0.01</cbc:PayableRoundingAmount><cbc:PayableAmount currencyID="EUR">0.18</cbc:PayableAmount>');
  });
  it("keeps old lines with a rounded quantity consistent", () => {
    const xml = squash(xmlOf(invoice([line("Conseil", 0.33, 100, 21, 33.33)], 40.33)));
    expect(xml).toContain('<cbc:PriceAmount currencyID="EUR">101</cbc:PriceAmount>');
  });
  it("refuses totals that do not match the lines", () => {
    expect(() => xmlOf(invoice([line("Conseil", 1, 100, 21, 100)], 150))).toThrow("total");
  });
});

it.each([["Belgium", null, "BE"], ["Belgique", null, "BE"], ["België", null, "BE"], ["Albanie", null, "AL"], ["fr", null, "FR"], [null, "NL123456789B01", "NL"], ["", "EL123456789", "GR"], [null, null, "BE"]])("country %s / VAT %s is %s", (country, vat, code) => {
  expect(countryCode(country, vat)).toBe(code);
});
it("refuses a country it does not know", () => { expect(() => countryCode("Atlantide", null)).toThrow("Atlantide"); });

it("suggests a 0% reason only when the client's country gives it", () => {
  expect(suggestedZeroVatReason({ country: "France", vat_number: "FR40303265045" })).toBe("intra_eu");
  expect(suggestedZeroVatReason({ country: "Albania", vat_number: null })).toBe("outside_belgium");
  expect(suggestedZeroVatReason(client)).toBeNull();
  expect(Object.keys(ZERO_VAT_REASONS)).toHaveLength(8);
});
