import { beforeEach, describe, expect, it, vi } from "vitest";
import { useCreateInvoice, useDeleteInvoice } from "@/hooks/useInvoices";

const state = vi.hoisted(() => ({ deleted: {} as { data: unknown; error: unknown }, insert: vi.fn(), rpc: vi.fn(), from: vi.fn(), invalidateQueries: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc: state.rpc, from: state.from } }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "me" } }) }));
vi.mock("@tanstack/react-query", () => ({
  useQueryClient: () => ({ invalidateQueries: state.invalidateQueries }),
  useQuery: vi.fn(),
  useMutation: (options: any) => ({ mutateAsync: async (input: any) => {
    const result = await options.mutationFn(input);
    options.onSuccess?.(result);
    return result;
  } }),
}));

const input = {
  client_id: "c", issue_date: "2026-12-22", due_date: "2027-01-21", subtotal: 33.33, vat_amount: 7, total: 40.33,
  lines: [{ time_entry_id: "t", description: "Conseil", quantity: 0.3333, unit_price: 100, vat_rate: 21, line_total: 33.33 }],
  time_entry_ids: ["t"], expense_ids: ["x"],
};

beforeEach(() => {
  vi.clearAllMocks();
  state.deleted = { data: { invoice_number: "2026-001", total: 121, client_id: "c" }, error: null };
  state.insert.mockResolvedValue({ error: null });
  state.from.mockReturnValue({ insert: state.insert, delete: () => ({ eq: () => ({ select: () => ({ maybeSingle: () => Promise.resolve(state.deleted) }) }) }) });
});

describe("creating an invoice", () => {
  it("sends the invoice, its lines and its sources in one database call", async () => {
    state.rpc.mockResolvedValue({ data: { id: "inv", invoice_number: "2026-007" }, error: null });
    await expect(useCreateInvoice().mutateAsync(input)).resolves.toMatchObject({ invoice_number: "2026-007" });
    expect(state.rpc).toHaveBeenCalledOnce();
    expect(state.rpc).toHaveBeenCalledWith("create_invoice", {
      _invoice: { client_id: "c", issue_date: "2026-12-22", due_date: "2027-01-21" }, _lines: input.lines, _time_ids: ["t"], _expense_ids: ["x"],
    });
    expect(state.from.mock.calls.map(([table]) => table)).toEqual(["audit_log"]);
  });
  it("reports a refusal instead of success", async () => {
    state.rpc.mockResolvedValue({ data: null, error: new Error("déjà facturées") });
    await expect(useCreateInvoice().mutateAsync(input)).rejects.toThrow("déjà facturées");
    expect(state.invalidateQueries).not.toHaveBeenCalled();
  });
});

it("refreshes the released hours, expenses, fees and advances after a deletion", async () => {
  await useDeleteInvoice().mutateAsync("inv");
  const keys = state.invalidateQueries.mock.calls.map(([q]) => q.queryKey[0]);
  expect(keys).toEqual(expect.arrayContaining(["invoices", "time_entries", "expenses", "client_flat_fees", "advance_deductions", "closing_inputs"]));
});

it("leaves a trace of a deleted invoice", async () => {
  await useDeleteInvoice().mutateAsync("inv");
  expect(state.insert).toHaveBeenCalledExactlyOnceWith({
    user_id: "me", action: "delete_invoice", table_name: "invoices", record_id: "inv",
    details: { invoice_number: "2026-001", total: 121, client_id: "c" },
  });
});

it("does not report a deletion that did not happen", async () => {
  state.deleted = { data: null, error: null };
  await expect(useDeleteInvoice().mutateAsync("inv")).rejects.toThrow("Facture introuvable");
  expect(state.insert).not.toHaveBeenCalled();
});
