import { describe, expect, it } from "vitest";
import { matchVatDeadline, type VatDeadline } from "@/lib/vat/deadlineMatch";
import { belgianDeadlines } from "../../supabase/functions/_shared/recurrence";

const row = (id: string, title: string, over: Partial<VatDeadline> = {}): VatDeadline => ({ id, title, client_id: "c1", category: "vat_return", status: "pending", due_date: "2027-02-22", ...over });
const ask = (rows: VatDeadline[], over: Partial<Parameters<typeof matchVatDeadline>[1]> = {}) => matchVatDeadline(rows, { clientId: "c1", kind: "vat", year: 2026, month: 11, quarter: null, ...over });
const va = (id: string, title: string, over: Partial<VatDeadline> = {}) => row(id, title, { category: "advance_payment", due_date: "2026-12-20", ...over });

describe("matchVatDeadline", () => {
  it("takes the return's month, not the earliest open deadline", () => {
    expect(ask([row("oct", "VAT Return – October 2026"), row("nov", "VAT Return – November 2026"), row("jan", "VAT Return – January 2027")])).toBe("nov");
  });
  it("takes the return's quarter", () => {
    expect(ask([row("q3", "VAT Return – Q3 2026 (Jul–Sep)"), row("q4", "VAT Return – Q4 2026 (Oct–Dec)")], { month: null, quarter: 4 })).toBe("q4");
  });
  it("chooses nothing when no deadline is for that period", () => {
    expect(ask([row("jan", "VAT Return – January 2027"), row("last", "VAT Return – November 2025"), row("q4", "VAT Return – Q4 2026")])).toBeNull();
  });
  it("ignores a title without a period", () => {
    expect(ask([row("x", "Déclaration TVA")])).toBeNull();
  });
  it("ignores another client, another kind and finished deadlines", () => {
    const title = "VAT Return – November 2026";
    expect(ask([row("a", title, { client_id: "c2" }), row("b", title, { category: "corporate_tax" }), row("c", title, { status: "completed" }), row("d", title, { status: "filed" })])).toBeNull();
  });
  it("reads the quarter of an advance payment, with or without a year", () => {
    const query = { kind: "va" as const, month: null, quarter: 4 };
    expect(ask([va("va3", "Advance Payment VA3 – 2026"), va("va4", "Advance Payment VA4 – 2026")], query)).toBe("va4");
    expect(ask([va("t4", "Versement anticipé T4")], query)).toBe("t4");
    expect(ask([va("old", "Advance Payment VA4 – 2025")], query)).toBeNull();
  });
  it("finds every deadline the app creates itself", () => {
    const rows = (vatFrequency: string) => belgianDeadlines({ clientId: "c1", clientType: "business", vatFrequency, year: 2026 }).map((d) => row(d.title, d.title, { category: d.category, due_date: d.due_date }));
    const months = rows("monthly"), quarters = rows("quarterly");
    for (let n = 1; n <= 12; n++) expect(ask(months, { month: n })).toBe(months.filter((d) => d.category === "vat_return")[n - 1].id);
    for (let n = 1; n <= 4; n++) {
      expect(ask(quarters, { month: null, quarter: n })).toContain(`Q${n} 2026`);
      expect(ask(quarters, { kind: "va", month: null, quarter: n })).toBe(`Advance Payment VA${n} – 2026`);
    }
  });
  it("chooses nothing without a client", () => {
    expect(ask([row("nov", "VAT Return – November 2026")], { clientId: "" })).toBeNull();
  });
});
