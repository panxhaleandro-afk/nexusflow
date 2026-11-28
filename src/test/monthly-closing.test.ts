// @vitest-environment node
import { describe, it, expect } from "vitest";
import { monthlyClosing } from "@/lib/monthlyClosing";

describe("monthly closing balance", () => {
  const base = { date: "2026-10-05", duration_minutes: 120, hourly_rate: 100, billable: true, invoiced: false };
  const run = () => monthlyClosing("2026-10", {
    entries: [
      { ...base, client_id: "c", approval_status: "approved" },
      { ...base, client_id: "c", approval_status: "submitted" },
      { ...base, client_id: "c", approval_status: "approved", date: "2026-11-02" },
    ],
    expenses: [{ client_id: "c", expense_date: "2026-10-10", amount: 100, markup_percent: 10, rebillable: true, invoiced: false }],
    fees: [{ client_id: "c", amount: 300, frequency: "monthly", start_date: "2026-01-01", active: true, end_date: null, last_billed_period: "2026-09" }],
    invoices: [
      { id: "adv", client_id: "c", issue_date: "2026-10-01", status: "sent", subtotal: 150, invoice_kind: "advance" },
      { id: "old", client_id: "c", issue_date: "2026-09-01", status: "sent", subtotal: 999, invoice_kind: "advance" },
    ],
    deductedAdvanceIds: ["old"],
  })[0];
  it("balance = approved + expenses + flat fees − open advances; unapproved and later-month hours excluded", () => {
    const r = run();
    expect(r.approvedValue).toBe(200);
    expect(r.pendingValue).toBe(200);
    expect(r.expenses).toBe(110);
    expect(r.flatFees).toBe(300);
    expect(r.openAdvances).toBe(150);
    expect(r.balance).toBe(460);
    expect(r.invoicedInMonth).toBe(150);
  });
});
