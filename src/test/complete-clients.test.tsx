import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import ClientEditDialog from "@/components/ClientEditDialog";
import CompleteClientsDialog from "@/components/CompleteClientsDialog";

const state = vi.hoisted(() => ({
  calls: [] as { patch: Record<string, unknown>; ids: string[]; onlyEmpty: boolean }[],
  audit: [] as Record<string, unknown>[],
  failAt: 0, toast: vi.fn(),
}));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "me" } }) }));
vi.mock("@/hooks/useSubscription", () => ({ useSubscription: () => ({}) }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: state.toast }) }));
vi.mock("@tanstack/react-query", () => ({
  useQuery: () => ({ data: [] }), useQueryClient: () => ({ invalidateQueries: vi.fn() }),
  useMutation: ({ mutationFn, onSuccess, onSettled }: any) => ({ isPending: false, mutateAsync: async (v: any) => {
    try { const r = await mutationFn(v); onSuccess?.(r, v); return r; } finally { onSettled?.(); }
  } }),
}));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: (table: string) => ({
  insert: async (row: Record<string, unknown>) => { if (table === "audit_log") state.audit.push(row); return { error: null }; },
  update: (patch: Record<string, unknown>) => {
    const call = { patch, ids: [] as string[], onlyEmpty: false };
    const q: any = {
      in: (_: string, ids: string[]) => { call.ids = ids; return q; },
      eq: (_: string, id: string) => { call.ids = [id]; return q; },
      is: (column: string, value: null) => { call.onlyEmpty = column === "vat_frequency" && value === null; return q; },
      select: () => q, single: () => q,
      then: (ok: any) => {
        state.calls.push(call);
        return Promise.resolve(state.calls.length === state.failAt ? { data: null, error: new Error("coupure") } : { data: call.ids.map((id) => ({ id })), error: null }).then(ok);
      },
    };
    return q;
  },
}) } }));
// Radix menus do not open in jsdom.
vi.mock("@/components/ui/select", async () => {
  const React = await import("react");
  const Ctx = React.createContext<any>(null);
  return {
    Select: ({ value, onValueChange, children }: any) => <Ctx.Provider value={{ value, onValueChange }}><div data-value={value ?? ""}>{children}</div></Ctx.Provider>,
    SelectTrigger: ({ children, id, "aria-label": label }: any) => <span id={id} aria-label={label}>{children}</span>,
    SelectValue: ({ placeholder }: any) => { const { value } = React.useContext(Ctx); return value ? null : <span>{placeholder}</span>; },
    SelectContent: ({ children }: any) => <div>{children}</div>,
    SelectItem: ({ value, children }: any) => { const { onValueChange } = React.useContext(Ctx); return <button type="button" onClick={() => onValueChange(value)}>{children}</button>; },
  };
});

const make = (id: string, extra = {}) => ({ id, company_name: `Client ${id}`, status: "active", client_type: "business", vat_frequency: null, vat_number: null, legal_form: null, date_of_birth: null, ...extra }) as any;
const option = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));

beforeEach(() => { state.calls = []; state.audit = []; state.failAt = 0; state.toast.mockClear(); });
afterEach(cleanup);

it("saves the chosen type and VAT frequency in batches of 100, on empty frequencies only", async () => {
  const clients = Array.from({ length: 250 }, (_, i) => make(String(i), { date_of_birth: "1970-01-01" }));
  render(<CompleteClientsDialog open onOpenChange={() => {}} clients={clients} />);
  expect(screen.getByRole("button", { name: /^Enregistrer/ })).toBeDisabled();
  fireEvent.click(screen.getByLabelText(/Tout sélectionner \(250\)/));
  option("Personne physique");
  option("Pas de déclaration TVA");
  expect(screen.getByText("250 fiches vont changer")).toBeInTheDocument();
  expect(state.calls).toEqual([]);
  option("Enregistrer 250 fiches");
  await waitFor(() => expect(state.calls).toHaveLength(6));
  expect(state.calls.map((c) => c.ids.length)).toEqual([100, 100, 50, 100, 100, 50]);
  expect(state.calls[0].patch).toEqual({ client_type: "physical_person" });
  expect(state.calls[3]).toMatchObject({ patch: { vat_frequency: "none" }, onlyEmpty: true });
  await waitFor(() => expect(state.audit).toHaveLength(1));
  expect(state.audit[0]).toMatchObject({ user_id: "me", action: "complete_clients", table_name: "clients", details: { count: 250, client_type: "physical_person", vat_frequency: "none" } });
});

it("empties the selection when the group changes, so that no hidden client is changed", () => {
  render(<CompleteClientsDialog open onOpenChange={() => {}} clients={[make("a", { date_of_birth: "1970-01-01" }), make("b", { legal_form: "SRL", vat_number: "BE1" })]} />);
  fireEvent.click(screen.getByLabelText(/Tout sélectionner \(2\)/));
  option(/^Société avec numéro de TVA/);
  expect(screen.getByText("Clients (0 choisi)")).toBeInTheDocument();
  expect(screen.queryByText("Client a")).toBeNull();
});

it("says what was saved when a batch fails", async () => {
  const close = vi.fn();
  state.failAt = 2;
  render(<CompleteClientsDialog open onOpenChange={close} clients={Array.from({ length: 150 }, (_, i) => make(String(i)))} />);
  fireEvent.click(screen.getByLabelText(/Tout sélectionner \(150\)/));
  option("Trimestrielle");
  option("Enregistrer 150 fiches");
  await waitFor(() => expect(state.toast).toHaveBeenCalled());
  expect(state.toast.mock.calls[0][0]).toMatchObject({ variant: "destructive", title: "Enregistrement interrompu" });
  expect(state.toast.mock.calls[0][0].description).toMatch(/^100 fiches enregistrées sur 150\. coupure/);
  expect(state.audit[0]).toMatchObject({ details: { count: 100 } });
  expect(close).not.toHaveBeenCalled();
});

it.each([[null, null], ["monthly", "monthly"]])("editing a file keeps its VAT frequency (%s)", async (stored, sent) => {
  render(<ClientEditDialog open onOpenChange={() => {}} client={make("a", { vat_frequency: stored })} />);
  if (!stored) expect(screen.getByText("À compléter")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: /Enregistrer|Sauvegarder/ }));
  await waitFor(() => expect(state.calls).toHaveLength(1));
  expect(state.calls[0].patch.vat_frequency).toBe(sent);
});
