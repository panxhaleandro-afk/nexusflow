// @vitest-environment node
import { describe, it, expect } from "vitest";
import { isInvoiceableTimeEntry, nextApprovalStatus } from "@/lib/timeApproval";
import { primaryRole, canSeeCosts, canApproveTime } from "@/lib/roles";
import { costRateAt, clientProfitability, flatFeeUsage } from "@/lib/profitability";
import { advanceDeductions } from "@/lib/advances";

describe("time approval", () => {
  const e = { billable: true, invoiced: false, client_id: "c" };
  it("only approved entries are invoiceable", () => {
    expect(isInvoiceableTimeEntry({ ...e, approval_status: "approved" })).toBe(true);
    expect(isInvoiceableTimeEntry({ ...e, approval_status: "submitted" })).toBe(false);
    expect(isInvoiceableTimeEntry({ ...e, approval_status: "draft" })).toBe(false);
  });
  it("collaborators cannot approve", () => {
    expect(nextApprovalStatus("submitted", "approve", false)).toBe("submitted");
    expect(nextApprovalStatus("submitted", "approve", true)).toBe("approved");
    expect(nextApprovalStatus("draft", "submit", false)).toBe("submitted");
  });
});

describe("roles", () => {
  it("collaborator hides costs and cannot approve", () => {
    expect(canSeeCosts("collaborator")).toBe(false);
    expect(canApproveTime("collaborator")).toBe(false);
    expect(canSeeCosts("manager")).toBe(true);
    expect(primaryRole(["user", "admin"])).toBe("admin");
  });
});

describe("profitability", () => {
  const rates = [
    { collaborator_user_id: null, hourly_cost: 40, valid_from: "2026-01-01", valid_to: "2026-06-30" },
    { collaborator_user_id: null, hourly_cost: 50, valid_from: "2026-07-01", valid_to: null },
  ];
  it("dated cost rate: a change does not touch the past", () => {
    expect(costRateAt(rates, "u", "2026-03-01")).toBe(40);
    expect(costRateAt(rates, "u", "2026-08-01")).toBe(50);
  });
  it("WIP, margin and realisation", () => {
    const [c] = clientProfitability([
      { client_id: "c", created_by: "u", date: "2026-03-01", duration_minutes: 60, hourly_rate: 100, billable: true, invoiced: true },
      { client_id: "c", created_by: "u", date: "2026-08-01", duration_minutes: 60, hourly_rate: 100, billable: true, invoiced: false },
    ], rates);
    expect(c).toMatchObject({ value: 200, invoicedValue: 100, wip: 100, cost: 90, margin: 10, realisation: 50 });
  });
  it("flat-fee alert at 80 %", () => {
    expect(flatFeeUsage(79, 100).alert).toBe(false);
    expect(flatFeeUsage(80, 100).alert).toBe(true);
  });
});

describe("advance deductions", () => {
  it("deducts the advance as a negative line with its VAT rate", () => {
    const r = advanceDeductions(1000, [{ id: "a", invoice_number: "2026-001", subtotal: 300, vat_amount: 63 }]);
    expect(r.lines[0]).toMatchObject({ line_total: -300, vat_rate: 21, advance_origin_id: "a" });
    expect(r.excess).toBe(0);
  });
  it("caps at the final amount and reports the excess for a credit note", () => {
    const r = advanceDeductions(200, [{ id: "a", invoice_number: "2026-001", subtotal: 300, vat_amount: 63 }]);
    expect(r.lines[0].line_total).toBe(-200);
    expect(r.excess).toBe(100);
  });
});
