import { describe, expect, it } from "vitest";
import { nextReminder, reminderMail } from "../../supabase/functions/_shared/reminders";
import { invoiceRemainingAmount } from "@/lib/clientPayments";

describe("which reminder is due", () => {
  it.each([
    ["on the due date", "2026-12-01", [], "2026-12-01", "due_date"],
    ["late, but nothing sent yet: still the first one", "2026-12-01", [], "2026-12-20", "due_date"],
    ["first sent less than a week ago", "2026-12-01", [["due_date", "2026-12-15T08:00:00Z"]], "2026-12-20", null],
    ["first sent a week ago", "2026-12-01", [["due_date", "2026-12-13T08:00:00Z"]], "2026-12-20", "7_days_overdue"],
    ["both sent", "2026-12-01", [["due_date", "2026-12-01T08:00:00Z"], ["7_days_overdue", "2026-12-08T08:00:00Z"]], "2026-12-20", null],
    ["not due yet", "2026-12-24", [], "2026-12-20", null],
  ] as const)("%s", (_name, due, sent, today, expected) => {
    expect(nextReminder(due, sent.map(([reminder_type, sent_at]) => ({ reminder_type, sent_at })), today)).toBe(expected);
  });
});

describe("amount asked", () => {
  const invoice = { id: "i", client_id: "c", invoice_number: "2026-001", issue_date: "2026-11-01", due_date: "2026-12-01", status: "sent", total: 1000 };
  it("is what is left after payments and credit notes", () => {
    const left = invoiceRemainingAmount(invoice, [{ invoice_id: "i", amount: 800 }], [{ invoice_id: "i", total: 50, status: "sent" }]);
    expect(left).toBe(150);
    const mail = reminderMail("due_date", { invoiceNumber: "2026-001", dueDate: "2026-12-01", total: 1000, remaining: left, company: {} });
    expect(mail.body).toContain("solde de €150,00");
    expect(mail.body).toContain("sur un total de €1000,00");
  });
  it("is the full amount when nothing was paid", () => {
    const mail = reminderMail("7_days_overdue", { invoiceNumber: "2026-001", dueDate: "2026-12-01", total: 1000, remaining: 1000, company: { company_name: "Cabinet", iban: "BE68539007547034" } });
    expect(mail.subject).toContain("SECOND RAPPEL");
    expect(mail.body).toContain("d'un montant de €1000,00");
    expect(mail.body).toContain("BE68539007547034");
    expect(mail.body).not.toContain("solde");
  });
});
