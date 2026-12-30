// @vitest-environment node
import { describe, expect, it } from "vitest";
import { clientUpdate, obligationLabel, updateMail, type UpdateDeadline } from "@/lib/clientUpdate";

const d = (over: Partial<UpdateDeadline>): UpdateDeadline => ({ id: "x", client_id: "c1", title: "VAT Return – November 2026", category: "vat_return", status: "pending", due_date: "2027-01-20", completed_at: null, ...over });
const period = { doneFrom: "2026-12-01", doneTo: "2026-12-31", today: "2027-01-01" };

describe("obligation names for the client", () => {
  it.each([
    ["VAT Return – November 2026", "vat_return", "Déclaration TVA novembre 2026", "Btw-aangifte november 2026", "VAT return November 2026"],
    ["VAT Return – Q4 2026 (Oct–Dec)", "vat_return", "Déclaration TVA 4e trimestre 2026", "Btw-aangifte 4e kwartaal 2026", "VAT return Q4 2026"],
    ["IPP via Accountant – Assessment year 2027 (income 2026)", "income_tax", "Déclaration à l'impôt des personnes physiques, exercice d'imposition 2027", "Aangifte personenbelasting, aanslagjaar 2027", "Personal income tax return, assessment year 2027"],
    ["IPP via Accountant – Tax year 2025", "income_tax", "Déclaration à l'impôt des personnes physiques, exercice d'imposition 2026", "Aangifte personenbelasting, aanslagjaar 2026", "Personal income tax return, assessment year 2026"],
    ["Corporate Tax (ISOC) – FY 2026", "corporate_tax", "Déclaration à l'impôt des sociétés, exercice comptable 2026", "Aangifte vennootschapsbelasting, boekjaar 2026", "Corporate tax return, financial year 2026"],
    ["Advance Payment VA2 – 2027", "advance_payment", "Versement anticipé VA2 2027", "Voorafbetaling VA2 2027", "Advance tax payment VA2 2027"],
    ["Comptes annuels 2025 !! client difficile", "annual_accounts", "Comptes annuels 2025", "Jaarrekening 2025", "Annual accounts 2025"],
    ["Paie janvier 2027", "payroll", "Paie janvier 2027", "Loonadministratie januari 2027", "Payroll January 2027"],
  ])("%s", (title, category, fr, nl, en) => {
    expect([obligationLabel({ client_id: "c1", title, category }, "fr"), obligationLabel({ client_id: "c1", title, category }, "nl"), obligationLabel({ client_id: "c1", title, category }, "en")]).toEqual([fr, nl, en]);
  });
  it("has no name for internal checks", () => {
    expect(obligationLabel({ client_id: "c1", title: "AML review – suspicious transaction", category: "other" }, "fr")).toBeNull();
    expect(obligationLabel({ client_id: "c1", title: "x", category: "new_category" }, "fr")).toBeNull();
  });
});

describe("contents of the status e-mail", () => {
  const rows = [
    d({ id: "1", status: "completed", completed_at: "2026-12-18T10:00:00Z", due_date: "2026-12-20" }),
    d({ id: "2", status: "completed", completed_at: "2026-11-18T10:00:00Z", title: "VAT Return – October 2026", due_date: "2026-11-20" }),
    d({ id: "3", status: "in_progress", title: "Corporate Tax (ISOC) – FY 2025", category: "corporate_tax", due_date: "2027-03-31" }),
    d({ id: "4", title: "VAT Return – December 2026", due_date: "2027-01-20" }),
    d({ id: "5", title: "VAT Return – January 2027", due_date: "2027-02-22" }),
    d({ id: "6", title: "Advance Payment VA4 – 2026", category: "advance_payment", due_date: "2026-12-21" }),
    d({ id: "7", title: "AML review overdue", category: "other", due_date: "2027-01-05" }),
    d({ id: "8", title: "KYC", category: "other", status: "completed", completed_at: "2026-12-10T10:00:00Z" }),
    d({ id: "9", title: "Data retention", category: "other", status: "in_progress" }),
  ];
  it("sorts the work and leaves internal checks out", () => {
    const u = clientUpdate(rows, ["Relevés"], "fr", period);
    expect(u.done).toEqual(["Déclaration TVA novembre 2026"]);
    expect(u.inProgress).toEqual(["Déclaration à l'impôt des sociétés, exercice comptable 2025 (31 mars 2027)"]);
    expect(u.upcoming).toEqual(["Déclaration TVA décembre 2026 (20 janvier 2027)"]);
    expect(u.missing).toEqual(["Relevés"]);
    expect(u.late).toEqual(["Versement anticipé VA4 2026"]);
    expect(u.empty).toBe(false);
  });
  it.each(["fr", "nl", "en"] as const)("never mentions internal checks or late work in the %s e-mail", (lang) => {
    const m = updateMail(clientUpdate(rows, ["Relevés"], lang, period), { lang, firm: "Cabinet Anna", links: ["https://x/depot#t"] });
    expect(`${m.subject} ${m.body}`).not.toMatch(/AML|KYC|retention|VA4|undefined/i);
    expect(m.body).toContain("https://x/depot#t"); expect(m.body).toContain("Relevés"); expect(m.body.trimEnd().endsWith("Cabinet Anna")).toBe(true);
  });
  it("reports nothing for a client with only internal or late work", () => {
    expect(clientUpdate(rows.filter((r) => ["6", "7", "8", "9"].includes(r.id)), [], "fr", period).empty).toBe(true);
  });
  it("names the personal tax return once and prefers the accountant's date", () => {
    const own = d({ id: "a", title: "Personal Income Tax (IPP) – Assessment year 2027 (income 2026)", category: "income_tax", due_date: "2027-06-30" });
    const mandate = d({ id: "b", title: "IPP via Accountant – Assessment year 2027 (income 2026)", category: "income_tax", due_date: "2027-10-15" });
    const june = { doneFrom: "2027-05-01", doneTo: "2027-05-31", today: "2027-06-10" };
    expect(clientUpdate([own, mandate], [], "fr", june).upcoming).toEqual([]);
    expect(clientUpdate([own, { ...mandate, status: "in_progress" }], [], "fr", june).inProgress).toEqual(["Déclaration à l'impôt des personnes physiques, exercice d'imposition 2027 (15 octobre 2027)"]);
  });
  it("leaves out empty sections", () => {
    const m = updateMail(clientUpdate([rows[0]], [], "fr", period), { lang: "fr", firm: "A", links: [] });
    expect(m.body).toContain("Terminé"); expect(m.body).not.toContain("En cours"); expect(m.body).not.toContain("documents");
  });
});
