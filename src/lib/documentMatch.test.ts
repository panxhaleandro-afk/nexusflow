import { describe, it, expect } from "vitest";
import { matchClient } from "./documentMatch";
const clients = [
  { id: "a", company_name: "Dupont SRL", vat_number: "BE0123.456.789" },
  { id: "b", company_name: "Bakkerij Peeters BV", vat_number: "BE0987654321" },
];
describe("matchClient", () => {
  it("matches by VAT number ignoring format", () => expect(matchClient(clients, { vat_number: "0123456789", company_name: "x" })?.id).toBe("a"));
  it("falls back to name without legal form", () => expect(matchClient(clients, { company_name: "Bakkerij Peeters" })?.id).toBe("b"));
  it("returns null when nothing matches", () => expect(matchClient(clients, { company_name: "Inconnu" })).toBeNull());
});
