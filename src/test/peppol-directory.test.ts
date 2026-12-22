// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { checkPeppol, directoryHost } from "../../supabase/functions/_shared/peppolDirectory";
import { participantCandidates } from "../../supabase/functions/_shared/peppolIds";
import { providerReferences, pickTransmission } from "../../supabase/functions/_shared/peppolReferences";

const NOW = "2026-12-22T10:00:00.000Z";
const client = { company_number: "0202.239.951", vat_number: "BE0202239951" };
// Answers as the public directory gives them (22/12/2026).
const dns = (data: string[] | null) => new Response(JSON.stringify(data ? { Status: 0, Answer: data.map((d) => ({ type: 35, data: d })) } : { Status: 3 }));
const NAPTR = "100 10 U Meta:SMP !.*!https://smp.example.com/peppol/! .";
const doc = "https://smp.example.com/iso6523-actorid-upis%3A%3A0208%3A0202239951/services/busdox-docid-qns%3A%3Aurn%3Aoasis%3Anames%3Aspecification%3Aubl%3Aschema%3Axsd%3AInvoice-2%3A%3AInvoice%23%23billing%3A3.0%3A%3A2.1";
const group = (prefix: string) => new Response(`<${prefix}ServiceGroup><${prefix}ServiceMetadataReferenceCollection><${prefix}ServiceMetadataReference href="${doc}"/></${prefix}ServiceMetadataReferenceCollection></${prefix}ServiceGroup>`);

describe("Peppol directory", () => {
  it("uses the current address format", async () => {
    // Checked against public DNS: this name exists for 0208:0202239951.
    expect(await directoryHost("0208:0202239951")).toMatch(/^[A-Z2-7]{52}\.iso6523-actorid-upis\.participant\.sml\.prod\.tech\.peppol\.org$/);
  });
  it.each(["", "smp:", "ns2:"])("finds a registered company (prefix '%s')", async (prefix) => {
    const get = vi.fn(async (url: string) => (url.includes("dns") ? dns([NAPTR]) : group(prefix)));
    const r = await checkPeppol(client, NOW, get as never);
    expect(r.capable).toBe(true);
    expect(get.mock.calls[1][0]).toBe("https://smp.example.com/peppol/iso6523-actorid-upis::0208%3A0202239951");
    expect(r.update).toMatchObject({ peppol_capable: true, peppol_participant_id: "0208:0202239951", peppol_smp_url: "https://smp.example.com/peppol", peppol_lookup_error: null });
    expect(r.documentTypes).toEqual(["urn:oasis:names:specification:ubl:schema:xsd:Invoice-2::Invoice##billing:3.0::2.1"]);
  });
  it("tries the VAT registration when the enterprise number is not registered", async () => {
    let n = 0;
    const r = await checkPeppol(client, NOW, (async (url: string) => (url.includes("dns") ? dns(n++ ? [NAPTR] : null) : group(""))) as never);
    expect(r.update.peppol_participant_id).toBe("9925:be0202239951");
  });
  it("says 'not registered' only when the directory says so", async () => {
    const r = await checkPeppol(client, NOW, (async () => dns(null)) as never);
    expect(r).toMatchObject({ capable: false, error: null });
    expect(r.update.peppol_capable).toBe(false);
  });
  it.each([
    ["DNS failure", async () => new Response(JSON.stringify({ Status: 2 }))],
    ["network failure", async () => { throw new Error("timeout"); }],
    ["SMP failure", async (url: string) => (url.includes("dns") ? dns([NAPTR]) : new Response("", { status: 503 }))],
  ])("keeps the earlier result after a %s", async (_name, get) => {
    const r = await checkPeppol(client, NOW, get as never);
    expect(r.capable).toBeNull();
    expect(r.error).toBeTruthy();
    expect(Object.keys(r.update).sort()).toEqual(["peppol_lookup_at", "peppol_lookup_error"]);
  });
  it("cannot tell without a Belgian company number", async () => {
    const get = vi.fn();
    const r = await checkPeppol({ company_number: null, vat_number: "FR40303265045" }, NOW, get as never);
    expect(r.capable).toBeNull();
    expect(get).not.toHaveBeenCalled();
  });
});

it.each([
  [{ company_number: "202.239.951" }, "0208:0202239951"],
  [{ company_number: "BE 0202.239.951" }, "0208:0202239951"],
  [{ company_number: "", vat_number: "BE0202239951" }, "0208:0202239951"],
  [{ company_number: "0202239952" }, undefined],
  [{ vat_number: "NL202239951B01" }, undefined],
])("participant ID of %o is %s", (c, id) => { expect(participantCandidates(c)[0]).toBe(id); });

describe("provider references in a webhook", () => {
  const row = "3f2b8c1e-0d1a-4c55-9a77-2f6f0b0f9c11";
  it("tries every reference Falco sends, message ID first", () => {
    expect(providerReferences({ transmission_reference: "FAL-9", message_id: "M-1", status: "rejected" })).toEqual(["M-1", "FAL-9"]);
    expect(providerReferences({ transmission_reference: 91, id: "evt" })).toEqual(["91"]);
  });
  it("matches the stored provider ID, and our own row ID only as a last resort", () => {
    const rows = [{ id: row, message_id: "FAL-9" }, { id: "other", message_id: "M-1" }];
    expect(pickTransmission(rows, ["M-1", "FAL-9"])).toBe(rows[1]);
    expect(pickTransmission(rows, ["unknown", "FAL-9"])).toBe(rows[0]);
    expect(pickTransmission(rows, [row])).toBe(rows[0]);
    expect(pickTransmission(rows, ["unknown"])).toBeUndefined();
  });
});
