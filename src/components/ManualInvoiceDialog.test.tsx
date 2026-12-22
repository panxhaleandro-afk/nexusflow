import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import ManualInvoiceDialog from "./ManualInvoiceDialog";

const create = vi.hoisted(() => vi.fn());
vi.mock("@/hooks/useClients", () => ({ useClients: () => ({ data: [{ id: "c", company_name: "Client", client_type: "business" }] }) }));
vi.mock("@/hooks/useInvoices", () => ({ useCreateInvoice: () => ({ mutateAsync: create, isPending: false }) }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock("@/components/ui/select", () => ({
  Select: ({ onValueChange, children }: any) => <div><button onClick={() => onValueChange("c")}>Choose</button>{children}</div>,
  SelectTrigger: () => null, SelectValue: () => null, SelectContent: () => null, SelectItem: () => null,
}));

beforeEach(() => { create.mockReset().mockResolvedValue({ id: "inv" }); });
afterEach(cleanup);

const fill = () => {
  fireEvent.click(screen.getAllByRole("button", { name: "Choose" })[0]);
  const inputs = document.querySelectorAll<HTMLInputElement>("input:not([type=checkbox])");
  fireEvent.change(inputs[0], { target: { value: "Conseil" } });
  fireEvent.change(inputs[2], { target: { value: "1000" } });
};
const advanceSwitch = () => document.querySelector<HTMLElement>("[role=switch],[role=checkbox],input[type=checkbox]")!;

it("does not carry the advance choice over to the next invoice", async () => {
  render(<ManualInvoiceDialog open onOpenChange={() => {}} />);
  fireEvent.click(advanceSwitch());
  fill();
  fireEvent.click(screen.getByRole("button", { name: "Créer la facture" }));
  await waitFor(() => expect(create).toHaveBeenCalledTimes(1));
  expect(create.mock.calls[0][0].invoice_kind).toBe("advance");

  await waitFor(() => expect(document.querySelectorAll<HTMLInputElement>("input:not([type=checkbox])")[0].value).toBe(""));
  fill();
  fireEvent.click(screen.getByRole("button", { name: "Créer la facture" }));
  await waitFor(() => expect(create).toHaveBeenCalledTimes(2));
  expect(create.mock.calls[1][0].invoice_kind).toBe("standard");
});

it("forgets the advance choice when the dialog is closed", () => {
  const onOpenChange = vi.fn();
  render(<ManualInvoiceDialog open onOpenChange={onOpenChange} />);
  const checked = () => { const s = advanceSwitch(); return s.getAttribute("aria-checked") ?? String((s as HTMLInputElement).checked); };
  fireEvent.click(advanceSwitch());
  expect(checked()).toBe("true");
  fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
  expect(onOpenChange).toHaveBeenCalledWith(false);
  expect(checked()).toBe("false");
});
