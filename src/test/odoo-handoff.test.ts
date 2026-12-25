import { beforeEach, describe, expect, it, vi } from "vitest";
import { monthlyOdooTransferEnabled, odooLocksInvoiceStatus, odooManagesInvoice } from "../../supabase/functions/_shared/odooHandoff";
import { push, transferPendingDrafts } from "../../supabase/functions/_shared/odooBilling";

const mock = vi.hoisted(() => ({ call: vi.fn(), search: vi.fn() }));
vi.mock("../../supabase/functions/_shared/odoo", () => ({
  Odoo: class { call = mock.call; search = mock.search; },
  normalizeVat: () => null,
}));

const invoice = { id: "invoice", status: "draft", created_by: "owner", total: 191.58,
  invoice_number: "2026-001", issue_date: "2026-12-01", clients: { id: "client", company_name: "Client", odoo_partner_id: 12, created_by: "owner" } };
function database(options: { enabled?: boolean; claimed?: boolean; linked?: boolean; linesError?: boolean; writeError?: boolean; clientOwner?: string; expense?: { created_by: string; document_path: string } } = {}) {
  const writes: { table: string; values: any }[] = [];
  const filters: [string, string, unknown][] = [];
  const from = vi.fn((table: string) => {
    let values: any;
    let columns = "";
    const result = () => {
      if (values) {
        writes.push({ table, values });
        if (options.writeError && values.odoo_move_id) return { data: null, error: new Error("write failed") };
        return { data: columns ? options.claimed === false ? null : { id: "invoice" } : null, error: null };
      }
      if (table === "odoo_settings") return { data: { enabled: options.enabled ?? true, last_test_ok: true, url: "https://odoo.example.com", database: "db", username: "user", api_key: "test" }, error: null };
      if (table === "invoice_lines") return options.linesError ? { data: null, error: new Error("lines failed") } : { data: [{ expense_id: options.expense ? "expense" : null, description: "Conseil modifié (30/11/2026)", quantity: 100 / 60, unit_price: 95, vat_rate: 21 }], error: null };
      if (table === "invoices") return { data: columns === "id" ? [{ id: "invoice" }] : { ...invoice, clients: { ...invoice.clients, created_by: options.clientOwner ?? "owner" }, odoo_move_id: options.linked ? 42 : null }, error: null };
      if (table === "expenses" && options.expense) return { data: [options.expense], error: null };
      return { data: null, error: null };
    };
    const q: any = {
      select: (s: string) => { columns = s; return q; },
      update: (v: any) => { values = v; return q; },
      insert: (v: any) => { values = v; return q; },
      eq: (key: string, value: unknown) => { filters.push(["eq", key, value]); return q; },
      is: (key: string, value: unknown) => { filters.push(["is", key, value]); return q; },
      in: () => q, or: () => q, order: () => q,
      maybeSingle: async () => result(),
      then: (resolve: any, reject: any) => Promise.resolve(result()).then(resolve, reject),
    };
    return q;
  });
  return { from, writes, filters };
}

beforeEach(() => {
  vi.clearAllMocks();
  mock.search.mockImplementation(async (model: string) => model === "res.partner" ? [12] : model === "account.tax" ? [21] : model === "account.journal" ? [1] : []);
  mock.call.mockImplementation(async (_model: string, method: string) => method === "create" ? 42 : [{ id: 42, name: "/", state: "draft", payment_state: "not_paid", amount_total: 191.58 }]);
});

describe("Optional Odoo draft handoff", () => {
  it("requires explicit delegation, monthly opt-in and a successful connection test", () => {
    expect(monthlyOdooTransferEnabled(null)).toBe(false);
    expect(monthlyOdooTransferEnabled({ enabled: true })).toBe(false);
    expect(monthlyOdooTransferEnabled({ enabled: false, monthly_auto_transfer: true, last_test_ok: true })).toBe(false);
    expect(monthlyOdooTransferEnabled({ enabled: true, monthly_auto_transfer: true, last_test_ok: false })).toBe(false);
    expect(monthlyOdooTransferEnabled({ enabled: true, monthly_auto_transfer: true, last_test_ok: true })).toBe(true);
  });
  it("keeps unlinked issued invoices payable locally when Odoo is delegated", () => {
    expect(odooLocksInvoiceStatus(true, { status: "sent" })).toBe(false);
    expect(odooLocksInvoiceStatus(true, { status: "paid", odoo_move_id: null })).toBe(false);
    expect(odooLocksInvoiceStatus(true, { status: "draft" })).toBe(true);
    expect(odooLocksInvoiceStatus(true, { status: "sent", odoo_move_id: 42 })).toBe(true);
    expect(odooLocksInvoiceStatus(false, { status: "sent", odoo_move_id: 42 })).toBe(true);
    expect(odooLocksInvoiceStatus(false, { status: "draft" })).toBe(false);
  });
  it("leaves local billing optional but keeps linked invoices under Odoo", () => {
    expect(odooManagesInvoice(false, {})).toBe(false);
    expect(odooManagesInvoice(true, {})).toBe(true);
    expect(odooManagesInvoice(false, { odoo_move_id: 42 })).toBe(true);
  });
  it("transfers current descriptions, precise hours and rates as an unposted Odoo invoice", async () => {
    const db = database();
    await push(db as any, "owner", "invoice");
    expect(mock.call).toHaveBeenCalledWith("account.move", "create", [expect.objectContaining({
      move_type: "out_invoice", partner_id: 12, ref: "NexusFlow:invoice",
      invoice_line_ids: [[0, 0, { name: "Conseil modifié (30/11/2026)", quantity: 100 / 60, price_unit: 95, tax_ids: [[6, 0, [21]]] }]],
    })]);
    expect(mock.call.mock.calls.every(([, method]) => ["create", "read"].includes(method))).toBe(true);
    expect(db.writes.find((w) => w.values.odoo_move_id)?.values).toMatchObject({ odoo_move_id: 42, odoo_state: "draft", odoo_error: null });
  });
  it("refuses transfer when delegation is disabled", async () => {
    await expect(push(database({ enabled: false }) as any, "owner", "invoice")).rejects.toThrow("Activez");
    expect(mock.call).not.toHaveBeenCalled();
  });
  it("refuses an already-linked invoice", async () => {
    await expect(push(database({ linked: true }) as any, "owner", "invoice")).rejects.toThrow("Déjà envoyée");
    expect(mock.call).not.toHaveBeenCalled();
  });
  it("does not create a duplicate during another transfer", async () => {
    await expect(push(database({ claimed: false }) as any, "owner", "invoice")).rejects.toThrow("déjà en cours");
    expect(mock.call).not.toHaveBeenCalled();
  });
  it("recovers a draft created before an interrupted local save", async () => {
    mock.search.mockImplementation(async (model: string) => model === "account.move" ? [42] : model === "res.partner" ? [12] : [21]);
    await push(database() as any, "owner", "invoice");
    expect(mock.call.mock.calls.some(([, method]) => method === "create")).toBe(false);
  });
  it("never sends another firm's client or expense", async () => {
    const foreign = [
      { clientOwner: "stranger" },
      { expense: { created_by: "stranger", document_path: "stranger/r.pdf" } },
      { expense: { created_by: "owner", document_path: "stranger/r.pdf" } },
    ];
    for (const options of foreign) await expect(push(database(options) as any, "owner", "invoice")).rejects.toThrow("cabinet");
    expect(mock.call).not.toHaveBeenCalled();
  });
  it("reports failed source reads", async () => {
    await expect(push(database({ linesError: true }) as any, "owner", "invoice")).rejects.toThrow("lines failed");
    expect(mock.call).not.toHaveBeenCalled();
  });
  it("reports a failed local link save", async () => {
    await expect(push(database({ writeError: true }) as any, "owner", "invoice")).rejects.toThrow("write failed");
  });
  it("rejects a missing VAT mapping instead of silently dropping VAT", async () => {
    mock.search.mockImplementation(async (model: string) => model === "account.tax" || model === "account.move" ? [] : [12]);
    await expect(push(database() as any, "owner", "invoice")).rejects.toThrow("21 %");
    expect(mock.call).not.toHaveBeenCalled();
  });
  it("retains the remote link and warns when the total differs", async () => {
    mock.call.mockImplementation(async (_model: string, method: string) => method === "create" ? 42 : [{ state: "draft", amount_total: 158.33 }]);
    const db = database();
    await expect(push(db as any, "owner", "invoice")).rejects.toThrow("total diffère");
    expect(db.writes.find((w) => w.values.odoo_move_id)?.values.odoo_error).toContain("Écart");
  });
  it("retries pending drafts from all months, not only the current month", async () => {
    const db = database();
    expect(await transferPendingDrafts(db as any, "owner")).toEqual({ transferred: 1, errors: [] });
    expect(db.filters).toContainEqual(["eq", "status", "draft"]);
    expect(db.filters).toContainEqual(["is", "odoo_move_id", null]);
    expect(db.filters.filter(([, key]) => key === "issue_date")).toEqual([]);
  });
});