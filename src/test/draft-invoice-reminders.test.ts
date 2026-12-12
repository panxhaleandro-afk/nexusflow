import { describe, expect, it, vi, afterEach } from "vitest";
import { pendingDraftInvoices } from "@/lib/draftInvoiceReminders";

afterEach(() => vi.useRealTimers());
const draft = { id: "november", status: "draft", issue_date: "2026-11-01", total: 121 };

describe("pending draft reminders", () => {
  it("includes a draft ready for review", () => {
    expect(pendingDraftInvoices([draft])).toEqual([draft]);
  });
  it.each(["2026-12-12", "2027-01-12", "2027-02-12"])("keeps an unsent November draft available on %s", (date) => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(date));
    expect(pendingDraftInvoices([draft]).map((i) => i.id)).toEqual(["november"]);
  });
  it("removes sent, paid and cancelled invoices", () => {
    expect(pendingDraftInvoices(["sent", "paid", "cancelled"].map((status) => ({ ...draft, status })))).toEqual([]);
  });
  it("does not remind about invoices already issued or sent in Odoo", () => {
    expect(pendingDraftInvoices([
      { ...draft, odoo_state: "posted" }, { ...draft, odoo_state: "cancel" },
      { ...draft, odoo_sent_at: "2026-12-01T10:00:00Z" },
    ])).toEqual([]);
  });
  it("keeps transferred Odoo drafts and puts the oldest first without changing amounts", () => {
    const recent = { ...draft, id: "december", issue_date: "2026-12-01", total: 242, odoo_state: "draft" };
    expect(pendingDraftInvoices([recent, draft])).toEqual([draft, recent]);
  });
});