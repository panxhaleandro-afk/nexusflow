// @vitest-environment node
import { describe, expect, it } from "vitest";
import { advanceDeductions, advanceUsage, openAdvanceInvoices } from "@/lib/advances";
import { hasHourlyRate, timeAmounts } from "@/lib/timeAmounts";
import { monthlyClosing } from "@/lib/monthlyClosing";
import { monthlyGroups } from "../../supabase/functions/_shared/monthlyGroups";
import { fetchAll } from "../../supabase/functions/_shared/fetchAll";

const OWNER = "owner", COLLAB = "collab", PARTNER = "partner", STRANGER = "stranger";
const firms = [{ id: "firm", owner_id: OWNER }];
const members = [{ firm_id: "firm", user_id: COLLAB, role: "collaborator" }, { firm_id: "firm", user_id: PARTNER, role: "partner" }];
const client = (id: string, created_by = OWNER, extra = {}) => ({ id, created_by, company_name: `Client ${id}`, client_type: "business", billing_client_id: null, ...extra });
const entry = (id: string, created_by: string, client_id: string, hourly_rate: number | null = 100) => ({ id, created_by, client_id, hourly_rate });

describe("amounts of a time line", () => {
  // Worked examples: Odoo multiplies the stored quantity by the price and rounds to cents.
  it.each([[20, 100, 0.3333, 33.33], [50, 90, 0.8333, 75], [90, 80, 1.5, 120], [10, 125, 0.1667, 20.84]])("%i minutes at €%i", (minutes, rate, quantity, total) => {
    expect(timeAmounts(minutes, rate)).toEqual({ quantity, unit_price: rate, line_total: total });
  });
  it("tells a missing rate from a deliberate zero", () => {
    expect([hasHourlyRate({ hourly_rate: null }), hasHourlyRate({}), hasHourlyRate({ hourly_rate: 0 }), hasHourlyRate({ hourly_rate: 80 })]).toEqual([false, false, true, true]);
  });
});

describe("advances", () => {
  const advance = { id: "a", client_id: "c", invoice_number: "2026-001", invoice_kind: "advance", status: "paid", subtotal: 1000, vat_amount: 210 };
  const line = (line_total: number, status = "sent") => ({ advance_origin_id: "a", line_total, invoices: { status } });

  it("offers what is left of a partly used advance, at the original VAT rate", () => {
    const [open] = openAdvanceInvoices([advance], advanceUsage([line(-400)]));
    expect(open.remaining).toBe(600);
    expect(advanceDeductions(2000, [open]).lines).toMatchObject([{ line_total: -600, vat_rate: 21, advance_origin_id: "a" }]);
  });
  it("ignores deductions on cancelled invoices", () => {
    expect(openAdvanceInvoices([advance], advanceUsage([line(-1000, "cancelled")]))[0].remaining).toBe(1000);
  });
  it("hides fully used, draft and cancelled advances", () => {
    expect(openAdvanceInvoices([advance], advanceUsage([line(-400), line(-600)]))).toEqual([]);
    expect(openAdvanceInvoices([{ ...advance, status: "draft" }, { ...advance, status: "cancelled" }], {})).toEqual([]);
  });
  it("keeps the rest of the advance in the monthly closing", () => {
    const [row] = monthlyClosing("2026-10", {
      entries: [{ client_id: "c", date: "2026-10-05", duration_minutes: 600, hourly_rate: 200, billable: true, invoiced: false, approval_status: "approved" }],
      expenses: [], fees: [], invoices: [{ ...advance, issue_date: "2026-09-01" }], advanceUsed: { a: 400 },
    });
    expect(row).toMatchObject({ openAdvances: 600, balance: 1400 });
  });
});

describe("monthly run grouping", () => {
  const run = (data: Partial<Parameters<typeof monthlyGroups>[0]>) => monthlyGroups({ entries: [], expenses: [], fees: [], clients: [], firms, members, ...data });

  it("puts the hours of the whole firm on one draft of the firm owner", () => {
    const { groups } = run({ clients: [client("c")], entries: [entry("1", OWNER, "c"), entry("2", COLLAB, "c")] });
    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({ user: OWNER, client: "c" });
    expect(groups[0].entries.map((e) => e.id)).toEqual(["1", "2"]);
  });
  it("leaves clients outside the firm with the person who entered the work", () => {
    const { groups } = run({ clients: [client("s", STRANGER)], entries: [entry("1", STRANGER, "s")] });
    expect(groups.map((g) => g.user)).toEqual([STRANGER]);
  });
  it("keeps a member's work for their own firm in that firm", () => {
    const both = [...firms, { id: "own", owner_id: COLLAB }];
    const { groups } = run({ firms: both, clients: [client("c"), client("mine", COLLAB)], entries: [entry("1", COLLAB, "c"), entry("2", COLLAB, "mine")] });
    expect(groups.map((g) => [g.client, g.user])).toEqual([["c", OWNER], ["mine", COLLAB]]);
  });
  it("reports a broken billing link to its own firm and still prepares everyone else", () => {
    const { groups, errors } = run({
      clients: [client("ok"), client("broken", STRANGER, { billing_client_id: "gone" })],
      entries: [entry("1", STRANGER, "broken"), entry("2", OWNER, "ok"), entry("3", STRANGER, "broken")],
    });
    expect(groups.map((g) => g.client)).toEqual(["ok"]);
    expect([...errors.keys()]).toEqual([STRANGER]);
    expect(errors.get(STRANGER)).toHaveLength(1);
    expect(errors.get(STRANGER)?.[0]).toContain("Client broken");
  });
  it("holds back hours without a rate and says so, instead of losing the client's draft", () => {
    const { groups, errors } = run({ clients: [client("c")], entries: [entry("1", OWNER, "c"), entry("2", OWNER, "c", null), entry("3", COLLAB, "c", null)] });
    expect(groups[0].entries.map((e) => e.id)).toEqual(["1"]);
    expect(errors.get(OWNER)).toEqual(["Client c : 2 prestation(s) sans tarif horaire, non facturée(s)"]);
  });
});

describe("reading every row", () => {
  it("goes on past the API row limit, whatever that limit is", async () => {
    const rows = Array.from({ length: 23 }, (_, i) => i);
    const apiLimit = 10;
    const result = await fetchAll((from, to) => Promise.resolve({ data: rows.slice(from, Math.min(to + 1, from + apiLimit)), error: null }));
    expect(result).toEqual(rows);
  });
  it("reports a failed page instead of returning a partial list", async () => {
    await expect(fetchAll((from) => Promise.resolve(from ? { data: null, error: new Error("page 2") } : { data: [1], error: null }))).rejects.toThrow("page 2");
  });
});
