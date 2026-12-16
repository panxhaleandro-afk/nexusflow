import { describe, expect, it } from "vitest";
import { recentOdooSendAlerts } from "@/lib/odooTransmissions";
import { newOdooSendEvents } from "../../supabase/functions/_shared/odooHandoff";

const now = new Date("2026-12-16T09:00:00Z");
const sent = { action: "sent", ok: true, created_at: "2026-12-15T10:00:00Z" };

describe("Odoo send alerts", () => {
  it("keeps a successful send from the last seven days", () => {
    expect(recentOdooSendAlerts([sent], now)).toEqual([sent]);
  });

  it("includes the exact seven-day boundary but excludes an eight-day-old send", () => {
    const boundary = { ...sent, created_at: "2026-12-09T09:00:00Z" };
    const old = { ...sent, created_at: "2026-12-08T08:59:59Z" };
    expect(recentOdooSendAlerts([old, boundary], now)).toEqual([boundary]);
  });

  it("does not alert for a failed send, a draft transfer or a future event", () => {
    expect(recentOdooSendAlerts([
      { ...sent, ok: false },
      { ...sent, action: "push" },
      { ...sent, created_at: "2026-12-16T09:01:00Z" },
    ], now)).toEqual([]);
  });

  it("puts the newest confirmed send first", () => {
    const newest = { ...sent, created_at: "2026-12-16T08:00:00Z" };
    expect(recentOdooSendAlerts([sent, newest], now)).toEqual([newest, sent]);
  });
});

describe("Odoo actual-send detection", () => {
  const invoices = [
    { id: "sent", odoo_move_id: 101 },
    { id: "draft", odoo_move_id: 102 },
    { id: "posted-not-sent", odoo_move_id: 103 },
    { id: "already-recorded", odoo_move_id: 104 },
  ];
  const moves = [
    { id: 101, name: "INV/2026/0101", is_move_sent: true },
    { id: 102, name: "/", is_move_sent: false },
    { id: 103, name: "INV/2026/0103", state: "posted", is_move_sent: false },
    { id: 104, name: "INV/2026/0104", is_move_sent: true },
  ];

  it("records only Odoo's actual send flag, not a posted or draft invoice", () => {
    expect(newOdooSendEvents(invoices, moves, new Set())).toEqual([
      { invoiceId: "sent", odooName: "INV/2026/0101" },
      { invoiceId: "already-recorded", odooName: "INV/2026/0104" },
    ]);
  });

  it("does not duplicate a send already present in the transmission history", () => {
    expect(newOdooSendEvents(invoices, moves, new Set(["already-recorded"]))).toEqual([
      { invoiceId: "sent", odooName: "INV/2026/0101" },
    ]);
  });
});
