import { beforeEach, describe, expect, it, vi } from "vitest";
import { useUpdateTimeEntry } from "@/hooks/useTimeEntries";

const state = vi.hoisted(() => ({
  from: vi.fn(),
  invalidateQueries: vi.fn(),
  failure: "",
  writes: [] as { table: string; id: string; values: any }[],
  lines: [] as any[],
  entry: { id: "time", client_id: "client", date: "2026-12-04", duration_minutes: 120, hourly_rate: 90, description: "Conseil modifié" },
}));

vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: state.from } }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({}) }));
vi.mock("@tanstack/react-query", () => ({
  useQueryClient: () => ({ invalidateQueries: state.invalidateQueries }),
  useMutation: (options: any) => ({ mutateAsync: async (input: any) => {
    const result = await options.mutationFn(input);
    options.onSuccess?.();
    return result;
  } }),
}));

beforeEach(() => {
  vi.clearAllMocks();
  state.failure = "";
  state.writes = [];
  state.lines = [
    { id: "draft-line", invoice_id: "draft", vat_rate: 21, invoices: { id: "draft", status: "draft", client_id: "client" } },
    { id: "sent-line", invoice_id: "sent", vat_rate: 21, invoices: { id: "sent", status: "sent", client_id: "client" } },
  ];
  state.from.mockImplementation((table: string) => {
    let selection = "";
    let values: any;
    let id = "";
    const result = () => {
      if (table === "time_entries") return { data: state.entry, error: null };
      const operation = values ? (table === "invoices" ? "invoice-write" : "line-write") : selection === "line_total, vat_rate" ? "totals-read" : "links-read";
      if (state.failure === operation) return { data: null, error: new Error(operation) };
      if (values) {
        state.writes.push({ table, id, values });
        return { data: null, error: null };
      }
      if (selection === "line_total, vat_rate") {
        const line = state.writes.find((write) => write.id === "draft-line");
        return { data: [{ line_total: line?.values.line_total ?? 80, vat_rate: 21 }, { line_total: 50, vat_rate: 6 }], error: null };
      }
      // Model the real Data API ambiguity caused by the advance-invoice FK.
      if (selection.includes("invoices!inner(")) return { data: null, error: new Error("PGRST201") };
      expect(selection).toContain("invoices!invoice_lines_invoice_id_fkey!inner(");
      return { data: state.lines, error: null };
    };
    const query: any = {
      select: (columns: string) => { selection = columns; return query; },
      update: (updates: any) => { values = updates; return query; },
      eq: (_column: string, value: string) => { id = value; return query; },
      single: async () => result(),
      then: (resolve: any, reject: any) => Promise.resolve(result()).then(resolve, reject),
    };
    return query;
  });
});

describe("Editing an invoiced time entry", () => {
  it("updates the draft line and totals, retaining other lines and VAT rates", async () => {
    await useUpdateTimeEntry().mutateAsync({ ...state.entry });
    expect(state.writes).toEqual([
      { table: "invoice_lines", id: "draft-line", values: { description: "Conseil modifié (04/12/2026)", quantity: 2, unit_price: 90, line_total: 180 } },
      { table: "invoices", id: "draft", values: { subtotal: 230, vat_amount: 40.8, total: 270.8 } },
    ]);
    expect(state.invalidateQueries).toHaveBeenCalledWith({ queryKey: ["invoices"] });
  });

  it("does not change sent invoice lines or totals", async () => {
    state.lines = state.lines.filter((line) => line.invoices.status === "sent");
    await useUpdateTimeEntry().mutateAsync({ ...state.entry });
    expect(state.writes).toEqual([]);
  });

  it.each(["links-read", "line-write", "totals-read", "invoice-write"])("reports %s failures instead of success", async (operation) => {
    state.failure = operation;
    await expect(useUpdateTimeEntry().mutateAsync({ ...state.entry })).rejects.toThrow(operation);
    expect(state.invalidateQueries).not.toHaveBeenCalled();
  });
});