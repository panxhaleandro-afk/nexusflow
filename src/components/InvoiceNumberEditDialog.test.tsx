import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import InvoiceNumberEditDialog, { normalizeInvoiceNumber } from "./InvoiceNumberEditDialog";

describe("normalizeInvoiceNumber", () => {
  it("trims whitespace", () => {
    expect(normalizeInvoiceNumber("  2025-099  ")).toBe("2025-099");
  });
  it("pads sequence to 3 digits", () => {
    expect(normalizeInvoiceNumber("2025-1")).toBe("2025-001");
    expect(normalizeInvoiceNumber("2025-12")).toBe("2025-012");
  });
  it("preserves sequences longer than 3 digits", () => {
    expect(normalizeInvoiceNumber("2025-1234")).toBe("2025-1234");
  });
  it("accepts alternative separators and missing separator", () => {
    expect(normalizeInvoiceNumber("2025_7")).toBe("2025-007");
    expect(normalizeInvoiceNumber("2025/7")).toBe("2025-007");
    expect(normalizeInvoiceNumber("2025 7")).toBe("2025-007");
    expect(normalizeInvoiceNumber("20257")).toBe("2025-007");
  });
  it("returns empty string for empty input", () => {
    expect(normalizeInvoiceNumber("")).toBe("");
    expect(normalizeInvoiceNumber("   ")).toBe("");
  });
  it("leaves unrecognized input unchanged (still trimmed)", () => {
    expect(normalizeInvoiceNumber("  abc  ")).toBe("abc");
  });
});

function setup(overrides: Partial<React.ComponentProps<typeof InvoiceNumberEditDialog>> = {}) {
  const onClose = vi.fn();
  const onSave = vi.fn();
  const utils = render(
    <InvoiceNumberEditDialog
      open
      originalNumber="2025-001"
      otherInvoiceNumbers={["2025-002", "2025-003"]}
      saving={false}
      onClose={onClose}
      onSave={onSave}
      {...overrides}
    />
  );
  return { onClose, onSave, ...utils };
}

describe("InvoiceNumberEditDialog — accessibility & behaviour", () => {
  beforeEach(() => vi.clearAllMocks());

  it("exposes a labelled dialog with an accessible title", () => {
    setup();
    const dialog = screen.getByRole("dialog");
    expect(dialog).toBeInTheDocument();
    expect(within(dialog).getByText("Modifier le numéro de facture")).toBeInTheDocument();
  });

  it("auto-focuses the input and links it to the help text via aria-describedby", () => {
    setup();
    const input = screen.getByLabelText("Numéro") as HTMLInputElement;
    expect(input).toHaveFocus();
    const describedBy = input.getAttribute("aria-describedby") ?? "";
    expect(describedBy).toContain("invoice-number-edit-help");
    expect(describedBy).toContain("invoice-number-edit-preview");
    expect(document.getElementById("invoice-number-edit-help")).toBeInTheDocument();
  });

  it("exposes a live region for the preview", () => {
    setup();
    const status = screen.getByRole("status");
    expect(status).toHaveAttribute("aria-live", "polite");
    expect(status).toHaveTextContent("Aperçu");
  });

  it("flags invalid format with aria-invalid and a destructive message", async () => {
    const user = userEvent.setup();
    setup();
    const input = screen.getByLabelText("Numéro");
    await user.clear(input);
    await user.type(input, "bad-number");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByText(/Format invalide/i)).toBeInTheDocument();
  });

  it("flags duplicate numbers with aria-invalid and a clear message", async () => {
    const user = userEvent.setup();
    setup();
    const input = screen.getByLabelText("Numéro");
    await user.clear(input);
    await user.type(input, "2025-002");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByText(/déjà utilisé/i)).toBeInTheDocument();
  });

  it("disables Save when unchanged and enables it when valid", async () => {
    const user = userEvent.setup();
    setup();
    const save = screen.getByRole("button", { name: "Enregistrer" });
    expect(save).toBeDisabled();
    const input = screen.getByLabelText("Numéro");
    await user.clear(input);
    await user.type(input, "2025-099");
    expect(save).toBeEnabled();
  });

  it("calls onSave with the trimmed value when clicking Enregistrer", async () => {
    const user = userEvent.setup();
    const { onSave } = setup();
    const input = screen.getByLabelText("Numéro");
    await user.clear(input);
    await user.type(input, "  2025-099  ");
    await user.click(screen.getByRole("button", { name: "Enregistrer" }));
    expect(onSave).toHaveBeenCalledWith("2025-099");
  });

  it("submits via the Enter key", async () => {
    const user = userEvent.setup();
    const { onSave } = setup();
    const input = screen.getByLabelText("Numéro");
    await user.clear(input);
    await user.type(input, "2025-099{Enter}");
    expect(onSave).toHaveBeenCalledWith("2025-099");
  });

  it("normalizes 'AAAA-N' to 'AAAA-NNN' before saving", async () => {
    const user = userEvent.setup();
    const { onSave } = setup();
    const input = screen.getByLabelText("Numéro");
    await user.clear(input);
    await user.type(input, "  2025-7  ");
    expect(screen.getByText(/Sera enregistré sous : 2025-007/i)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Enregistrer" }));
    expect(onSave).toHaveBeenCalledWith("2025-007");
  });

  it("treats normalized value as duplicate against existing numbers", async () => {
    const user = userEvent.setup();
    const { onSave } = setup({ otherInvoiceNumbers: ["2025-002"] });
    const input = screen.getByLabelText("Numéro");
    await user.clear(input);
    await user.type(input, "2025-2");
    expect(screen.getByText(/déjà utilisé/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Enregistrer" })).toBeDisabled();
    expect(onSave).not.toHaveBeenCalled();
  });

  it("restores the original value via the restore button", async () => {
    const user = userEvent.setup();
    setup();
    const input = screen.getByLabelText("Numéro") as HTMLInputElement;
    await user.clear(input);
    await user.type(input, "2025-099");
    expect(input.value).toBe("2025-099");
    await user.click(screen.getByRole("button", { name: /Restaurer/i }));
    expect(input.value).toBe("2025-001");
  });

  it("closes immediately when there are no unsaved changes", async () => {
    const user = userEvent.setup();
    const { onClose } = setup();
    await user.click(screen.getByRole("button", { name: "Annuler" }));
    expect(onClose).toHaveBeenCalled();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("opens a confirmation alert when cancelling with unsaved changes", async () => {
    const user = userEvent.setup();
    const { onClose } = setup();
    const input = screen.getByLabelText("Numéro");
    await user.clear(input);
    await user.type(input, "2025-099");
    await user.click(screen.getByRole("button", { name: "Annuler" }));
    const alert = await screen.findByRole("alertdialog");
    expect(alert).toBeInTheDocument();
    expect(within(alert).getByText(/Annuler les modifications/i)).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("keeps the dialog open when choosing 'Continuer la modification'", async () => {
    const user = userEvent.setup();
    const { onClose } = setup();
    const input = screen.getByLabelText("Numéro");
    await user.clear(input);
    await user.type(input, "2025-099");
    await user.click(screen.getByRole("button", { name: "Annuler" }));
    await user.click(await screen.findByRole("button", { name: /Continuer la modification/i }));
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("calls onClose when confirming abandon of changes", async () => {
    const user = userEvent.setup();
    const { onClose } = setup();
    const input = screen.getByLabelText("Numéro");
    await user.clear(input);
    await user.type(input, "2025-099");
    await user.click(screen.getByRole("button", { name: "Annuler" }));
    await user.click(await screen.findByRole("button", { name: /Abandonner/i }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("disables interactive controls while saving", () => {
    setup({ saving: true });
    expect(screen.getByRole("button", { name: /Enregistrement/i })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Annuler" })).toBeDisabled();
    expect(screen.getByRole("button", { name: /Restaurer/i })).toBeDisabled();
  });

  it("supports keyboard navigation through the action buttons", async () => {
    const user = userEvent.setup();
    setup();
    const input = screen.getByLabelText("Numéro");
    expect(input).toHaveFocus();
    await user.clear(input);
    await user.type(input, "2025-099");
    // Tab order: input → Restaurer → Annuler → Enregistrer
    await user.tab();
    expect(screen.getByRole("button", { name: /Restaurer/i })).toHaveFocus();
    await user.tab();
    expect(screen.getByRole("button", { name: "Annuler" })).toHaveFocus();
    await user.tab();
    expect(screen.getByRole("button", { name: "Enregistrer" })).toHaveFocus();
  });
});
