import { describe, expect, it } from "vitest";
import { billingClientId, sourceDescription } from "../../supabase/functions/_shared/billingClient";
import { monthlyClosing } from "@/lib/monthlyClosing";

const clients = [
  { id: "tiptong", company_name: "TipTong", client_type: "business" },
  { id: "fedrik", company_name: "Fedrik De Beul", client_type: "individual", billing_client_id: "tiptong" },
];
describe("Entité de facturation", () => {
  it("routes Fedrik to TipTong only with an explicit billing choice", () => {
    expect(billingClientId("fedrik", clients)).toBe("tiptong");
    expect(billingClientId("fedrik", [{ ...clients[1], billing_client_id: null }, clients[0]])).toBe("fedrik");
  });
  it("retains source dossier attribution without changing the source", () => {
    expect(sourceDescription("Conseil", "fedrik", "tiptong", clients)).toBe("Fedrik De Beul — Conseil");
    expect(clients[1].id).toBe("fedrik");
    expect(sourceDescription("Conseil", "tiptong", "tiptong", clients)).toBe("Conseil");
  });
  it.each([
    { data: [{ ...clients[1], billing_client_id: "missing" }] },
    { data: [{ ...clients[1], billing_client_id: "fedrik", client_type: "business" }] },
    { data: [clients[1], { ...clients[0], client_type: "individual" }] },
    { data: [clients[1], { ...clients[0], billing_client_id: "fedrik" }] },
  ])("rejects missing, personal, cyclic or chained targets", ({ data }) => {
    expect(() => billingClientId("fedrik", data)).toThrow();
  });
  it("consolidates approved work, expenses and flat fees on TipTong in closing", () => {
    const entry = { client_id: "fedrik", date: "2026-11-15", duration_minutes: 90, hourly_rate: 80, billable: true, invoiced: false, approval_status: "approved" };
    const rows = monthlyClosing("2026-11", {
      clients, entries: [entry, { ...entry, client_id: "tiptong", duration_minutes: 60 }, { ...entry, approval_status: "draft", duration_minutes: 30 }],
      expenses: [{ client_id: "fedrik", expense_date: "2026-11-15", amount: 50, markup_percent: 10, rebillable: true, invoiced: false }],
      fees: [{ client_id: "fedrik", amount: 100, frequency: "monthly", start_date: "2026-01-01", active: true }],
      invoices: [{ id: "advance", client_id: "tiptong", issue_date: "2026-11-01", status: "sent", subtotal: 50, invoice_kind: "advance" }], deductedAdvanceIds: [],
    });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ clientId: "tiptong", approvedHours: 2.5, approvedValue: 200, pendingValue: 40, expenses: 55, flatFees: 100, openAdvances: 50, balance: 305 });
    expect(entry.client_id).toBe("fedrik");
  });
  it("keeps issued invoices on their original debtor after a linkage change", () => {
    const rows = monthlyClosing("2026-11", { clients, entries: [], expenses: [], fees: [], invoices: [{ id: "old", client_id: "fedrik", issue_date: "2026-11-01", status: "sent", subtotal: 200 }], deductedAdvanceIds: [] });
    expect(rows[0]).toMatchObject({ clientId: "fedrik", invoicedInMonth: 200 });
  });
});