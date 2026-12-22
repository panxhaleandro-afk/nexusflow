import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PeppolSendButton } from "./PeppolSendButton";
import PeppolStatusBadge from "./PeppolStatusBadge";

const state = vi.hoisted(() => ({ invoice: null as any, update: vi.fn(), send: vi.fn() }));
vi.mock("@/hooks/useInvoices", () => ({
  useInvoice: () => ({ data: state.invoice, isLoading: false, error: null }),
  useUpdateInvoice: () => ({ mutateAsync: state.update, isPending: false }),
}));
vi.mock("@/hooks/usePeppolSend", () => ({ usePeppolSend: () => ({ mutate: state.send, isPending: false }) }));
afterEach(cleanup);
beforeEach(() => { state.update.mockReset().mockResolvedValue({}); state.send.mockReset(); });

const open = () => {
  render(<PeppolSendButton invoiceId="i" invoiceNumber="2026-001" invoiceStatus="sent" einvoiceStatus="not_sent" clientName="Client" clientPeppolCapable clientParticipantId="0208:0202239951" />);
  fireEvent.click(screen.getByTitle("Envoyer via PEPPOL"));
};
const confirm = () => screen.getByRole("button", { name: "Envoyer" });

describe("sending a 0% invoice through Peppol", () => {
  it("asks why there is no VAT before it can be sent", () => {
    state.invoice = { id: "i", zero_vat_reason: null, invoice_lines: [{ vat_rate: 0 }], clients: { country: "Belgium", vat_number: "BE0202239951" } };
    open();
    expect(screen.getByText(/Motif du 0 % de TVA/)).toBeTruthy();
    expect(confirm()).toBeDisabled();
  });
  it("proposes the reason that follows from the client's country and saves it before sending", async () => {
    state.invoice = { id: "i", zero_vat_reason: null, invoice_lines: [{ vat_rate: 0 }], clients: { country: "France", vat_number: "FR40303265045" } };
    open();
    fireEvent.click(confirm());
    await waitFor(() => expect(state.send).toHaveBeenCalled());
    expect(state.update).toHaveBeenCalledWith({ id: "i", zero_vat_reason: "intra_eu" });
    expect(state.update.mock.invocationCallOrder[0]).toBeLessThan(state.send.mock.invocationCallOrder[0]);
  });
  it("asks nothing when every line has VAT", async () => {
    state.invoice = { id: "i", zero_vat_reason: null, invoice_lines: [{ vat_rate: 21 }], clients: { country: "Belgium" } };
    open();
    expect(screen.queryByText(/Motif du 0 % de TVA/)).toBeNull();
    fireEvent.click(confirm());
    await waitFor(() => expect(state.send).toHaveBeenCalled());
    expect(state.update).not.toHaveBeenCalled();
  });
});

it("shows a failed check as 'not checked', not as 'not on Peppol'", () => {
  render(<PeppolStatusBadge capable={null} error="Annuaire Peppol indisponible" />);
  expect(screen.getByText("PEPPOL : vérification impossible")).toBeTruthy();
});
