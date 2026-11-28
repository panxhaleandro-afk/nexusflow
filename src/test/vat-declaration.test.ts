// @vitest-environment node
import { describe, it, expect } from "vitest";
import { parseVatXml, UnsafeXmlError } from "../../supabase/functions/_shared/vatXml";
import { buildOgm, isValidOgm, formatOgm } from "@/lib/vat/ogm";
import { vatPaymentDueDate, buildVatEmail, vatOutcome } from "@/lib/vat/vatEmail";

const intervat = `<?xml version="1.0" encoding="UTF-8"?>
<ns2:VATConsignment xmlns:ns2="http://www.minfin.fgov.be/VATConsignment">
  <ns2:VATDeclaration SequenceNumber="1">
    <ns2:Declarant><ns2:VATNumber>0123456749</ns2:VATNumber><ns2:Name>ACME SRL</ns2:Name></ns2:Declarant>
    <ns2:Period><ns2:Year>2026</ns2:Year><ns2:Quarter>3</ns2:Quarter></ns2:Period>
    <ns2:Data><ns2:Amount GridNumber="54">2100.00</ns2:Amount><ns2:Amount GridNumber="71">1234.56</ns2:Amount></ns2:Data>
  </ns2:VATDeclaration>
</ns2:VATConsignment>`;

describe("VAT XML parsing", () => {
  it("reads Intervat grids 71/72, VAT number and quarter", () => {
    const r = parseVatXml(intervat);
    expect(r).toMatchObject({ vatNumber: "0123456749", year: 2026, quarter: 3, month: null, case71: 1234.56, case72: 0 });
  });
  it("reads accounting-software style tags", () => {
    const r = parseVatXml(`<Decl><VatNumber>BE 0123.456.749</VatNumber><Year>2026</Year><Month>10</Month><Grid72>88,40</Grid72></Decl>`);
    expect(r).toMatchObject({ vatNumber: "0123456749", month: 10, case71: 0, case72: 88.4 });
  });
  it("rejects DOCTYPE / ENTITY payloads (XXE)", () => {
    expect(() => parseVatXml(`<!DOCTYPE x [<!ENTITY e SYSTEM "file:///etc/passwd">]><x>&e;</x>`)).toThrow(UnsafeXmlError);
  });
});

describe("Structured communication (OGM)", () => {
  it("computes the mod-97 check, 97 when remainder is 0", () => {
    expect(buildOgm("0000000097")).toBe("+++000/0000/09797+++");
    expect(buildOgm("1234567890")).toBe("+++123/4567/89002+++");
  });
  it("validates and formats", () => {
    expect(isValidOgm("+++123/4567/89002+++")).toBe(true);
    expect(isValidOgm("123456789003")).toBe(false);
    expect(formatOgm("123456789002")).toBe("+++123/4567/89002+++");
  });
});

describe("VAT payment due date: 20th of the month after the period", () => {
  it("quarterly and monthly, with year rollover", () => {
    expect(vatPaymentDueDate({ year: 2026, quarter: 3 })).toBe("2026-10-20");
    expect(vatPaymentDueDate({ year: 2026, quarter: 4 })).toBe("2027-01-20");
    expect(vatPaymentDueDate({ year: 2026, month: 5 })).toBe("2026-06-20");
  });
});

describe("VAT client e-mail", () => {
  const base = { clientName: "ACME", periodLabel: "Q3 2026", dueDate: "2026-10-20", spfIban: "BE39679200229319", spfBic: "PCHQBEBB" };
  it("payable mail carries amount, SPF account and OGM", () => {
    const e = buildVatEmail({ ...base, lang: "fr", case71: 1234.56, case72: 0, ogm: "123456789002" });
    expect(e.subject).toContain("à payer");
    expect(e.body).toContain("BE39 6792 0022 9319");
    expect(e.body).toContain("+++123/4567/89002+++");
    expect(e.body).toContain("20 octobre 2026");
  });
  it("zero return has no payment instructions; refund explains recovery", () => {
    expect(buildVatEmail({ ...base, lang: "fr", case71: 0, case72: 0 }).body).not.toContain("SPF Finances :");
    expect(buildVatEmail({ ...base, lang: "nl", case71: 0, case72: 50 }).subject).toContain("terug te vorderen");
    expect(vatOutcome(0, 0)).toBe("zero");
  });
});
