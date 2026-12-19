import { describe, it, expect } from "vitest";
import {
  dueAdvances,
  invoiceRemainingAmount,
  summarizeClientBalances,
  summarizeSingleClientBalance,
} from "@/lib/clientPayments";

const clients = [
  { id: "c1", company_name: "Alpha SRL" },
  { id: "c2", company_name: "Beta SA" },
];

describe("client payments and remaining balance", () => {
  it("calculates remaining balance from issued invoices minus credit notes and payments, ignoring drafts and cancelled", () => {
    const invoices = [
      { id: "i1", client_id: "c1", invoice_number: "2026-001", issue_date: "2026-11-01", status: "sent", total: 1000, invoice_kind: "standard" },
      { id: "i2", client_id: "c1", invoice_number: "2026-002", issue_date: "2026-11-10", status: "draft", total: 500, invoice_kind: "standard" },
      { id: "i3", client_id: "c1", invoice_number: "2026-003", issue_date: "2026-11-12", status: "cancelled", total: 300, invoice_kind: "standard" },
    ];
    const creditNotes = [{ id: "cn1", invoice_id: "i1", total: 100, status: "issued" }];
    const payments = [
      { id: "p1", client_id: "c1", invoice_id: "i1", amount: 350, payment_date: "2026-11-15" },
      { id: "p2", client_id: "c1", invoice_id: null, amount: 150, payment_date: "2026-11-20" },
    ];

    const summary = summarizeSingleClientBalance(clients[0], invoices, payments, creditNotes, "2026-12-17");
    expect(summary.invoicedTotal).toBe(900);
    expect(summary.paidTotal).toBe(500);
    expect(summary.remainingBalance).toBe(400);
    expect(summary.paymentCount).toBe(2);
    expect(summary.lastPaymentDate).toBe("2026-11-20");
  });

  it("counts invoices already marked paid without double-counting linked payments", () => {
    const invoices = [
      { id: "i1", client_id: "c1", invoice_number: "2026-001", issue_date: "2026-10-01", status: "paid", total: 605, invoice_kind: "standard" },
      { id: "i2", client_id: "c1", invoice_number: "2026-002", issue_date: "2026-11-01", status: "paid", total: 242, invoice_kind: "standard" },
    ];
    const payments = [
      { id: "p1", client_id: "c1", invoice_id: "i1", amount: 605, payment_date: "2026-10-10" },
    ];

    const summary = summarizeSingleClientBalance(clients[0], invoices, payments, [], "2026-12-17");
    expect(summary.invoicedTotal).toBe(847);
    expect(summary.paidTotal).toBe(847);
    expect(summary.remainingBalance).toBe(0);
    expect(summary.overpayment).toBe(0);
  });

  it("alerts when an unpaid advance invoice is due today or overdue, and excludes future or paid advances", () => {
    const invoices = [
      { id: "a1", client_id: "c1", invoice_number: "2026-010", issue_date: "2026-11-01", due_date: "2026-12-10", status: "sent", total: 500, invoice_kind: "advance" },
      { id: "a2", client_id: "c2", invoice_number: "2026-011", issue_date: "2026-12-01", due_date: "2026-12-17", status: "sent", total: 300, invoice_kind: "advance" },
      { id: "a3", client_id: "c2", invoice_number: "2026-012", issue_date: "2026-12-15", due_date: "2027-01-15", status: "sent", total: 400, invoice_kind: "advance" },
      { id: "a4", client_id: "c1", invoice_number: "2026-013", issue_date: "2026-11-01", due_date: "2026-11-15", status: "paid", total: 250, invoice_kind: "advance" },
      { id: "s1", client_id: "c1", invoice_number: "2026-014", issue_date: "2026-11-01", due_date: "2026-11-15", status: "sent", total: 900, invoice_kind: "standard" },
    ];
    const payments = [
      { id: "p1", client_id: "c1", invoice_id: "a1", amount: 200, payment_date: "2026-12-05" },
      { id: "p2", client_id: "c2", invoice_id: "a2", amount: 300, payment_date: "2026-12-16" },
    ];

    const due = dueAdvances(invoices, payments, [], clients, "2026-12-17");
    expect(due).toHaveLength(1);
    expect(due[0]).toMatchObject({
      invoiceId: "a1",
      clientId: "c1",
      clientName: "Alpha SRL",
      invoiceNumber: "2026-010",
      total: 500,
      paid: 200,
      remaining: 300,
      isOverdue: true,
    });
    expect(invoiceRemainingAmount(invoices[0], payments)).toBe(300);
    expect(invoiceRemainingAmount(invoices[1], payments)).toBe(0);
  });

  it("sorts clients with due advances first, then highest remaining balance", () => {
    const invoices = [
      { id: "i1", client_id: "c2", invoice_number: "2026-020", issue_date: "2026-11-01", due_date: "2026-11-20", status: "sent", total: 1000, invoice_kind: "standard" },
      { id: "a1", client_id: "c1", invoice_number: "2026-021", issue_date: "2026-11-01", due_date: "2026-12-01", status: "sent", total: 200, invoice_kind: "advance" },
    ];

    const list = summarizeClientBalances(clients, invoices, [], [], "2026-12-17");
    expect(list.map((c) => c.clientId)).toEqual(["c1", "c2"]);
    expect(list[0].dueAdvanceTotal).toBe(200);
    expect(list[1].remainingBalance).toBe(1000);
  });
});