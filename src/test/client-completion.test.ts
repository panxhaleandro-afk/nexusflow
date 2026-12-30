// @vitest-environment node
import { describe, expect, it } from "vitest";
import { completionGroup, needsCompletion, planCompletion } from "@/lib/clientCompletion";

const base = { status: "active", client_type: "business", vat_frequency: null, vat_number: null, legal_form: null, date_of_birth: null };
const client = (id: string, extra = {}) => ({ id, ...base, ...extra });

describe("files to complete", () => {
  it.each([
    [{ date_of_birth: "1970-01-01" }, "person"],
    [{ date_of_birth: "1970-01-01", vat_number: "BE0123456749" }, "self_employed"],
    [{ legal_form: "SRL", vat_number: "BE0123456749" }, "company_vat"],
    [{ legal_form: "ASBL", vat_number: "" }, "company"],
    [{ vat_number: "BE0123456749" }, "vat_only"],
    [{}, "unknown"],
    // A legal form weighs more than a birth date, which may be the director's.
    [{ legal_form: "SRL", date_of_birth: "1970-01-01" }, "company"],
  ])("%j is in group %s", (extra, group) => {
    expect(completionGroup(client("a", extra))).toBe(group);
  });
  it("asks for a missing VAT frequency, or a type that does not fit", () => {
    expect(needsCompletion(client("a"))).toBe(true);
    expect(needsCompletion(client("a", { vat_frequency: "none" }))).toBe(false);
    expect(needsCompletion(client("a", { vat_frequency: "quarterly", date_of_birth: "1970-01-01" }))).toBe(true);
    expect(needsCompletion(client("a", { vat_frequency: "quarterly", date_of_birth: "1970-01-01", client_type: "physical_person" }))).toBe(false);
    expect(needsCompletion(client("a", { status: "inactive" }))).toBe(false);
  });
});

describe("preview", () => {
  const clients = [client("empty"), client("filled", { vat_frequency: "monthly" }), client("person", { client_type: "physical_person" })];
  it("never replaces a VAT frequency that is already filled in", () => {
    expect(planCompletion(clients, { clientType: "", vatFrequency: "quarterly" })).toEqual({ typeIds: [], vatIds: ["empty", "person"], changed: 2, kept: 1 });
  });
  it("changes only the types that differ, and counts each client once", () => {
    expect(planCompletion(clients, { clientType: "physical_person", vatFrequency: "none" })).toEqual({ typeIds: ["empty", "filled"], vatIds: ["empty", "person"], changed: 3, kept: 1 });
  });
  it("changes nothing without a choice", () => {
    expect(planCompletion(clients, { clientType: "", vatFrequency: "" })).toEqual({ typeIds: [], vatIds: [], changed: 0, kept: 0 });
  });
});
