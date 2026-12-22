import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import ContactPersonsTab from "./ContactPersonsTab";

const m = vi.hoisted(() => ({ create: vi.fn(), update: vi.fn(), upload: vi.fn(), toast: vi.fn() }));
vi.mock("@/hooks/useContactPersons", () => ({
  useContactPersons: () => ({ data: [], isLoading: false }), useCreateContactPerson: () => ({ mutateAsync: m.create }),
  useUpdateContactPerson: () => ({ mutateAsync: m.update }), useDeleteContactPerson: () => ({ mutateAsync: vi.fn() }),
}));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "me" } }) }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: m.toast }) }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { storage: { from: () => ({ upload: m.upload }) } } }));
afterEach(() => { cleanup(); vi.clearAllMocks(); });

const add = async () => {
  render(<ContactPersonsTab clientId="client" />);
  fireEvent.click(screen.getByRole("button", { name: /add contact/i }));
  const form = document.querySelector("form")!;
  fireEvent.change(form.querySelector<HTMLInputElement>("input[required]")!, { target: { value: "Anne" } });
  fireEvent.change(form.querySelector<HTMLInputElement>("input[type=file]")!, { target: { files: [new File(["x"], "carte.pdf")] } });
  m.create.mockResolvedValue({ id: "contact" });
  fireEvent.submit(form);
};

it("stores the ID document in the user's own folder", async () => {
  m.upload.mockResolvedValue({ error: null });
  await add();
  await waitFor(() => expect(m.update).toHaveBeenCalled());
  expect(m.upload.mock.calls[0][0]).toBe("me/client/contacts/contact/id-document.pdf");
});

it("closes the form when only the document fails, so a second try cannot create a duplicate", async () => {
  m.upload.mockResolvedValue({ error: new Error("refused") });
  await add();
  await waitFor(() => expect(document.querySelector("form")).toBeNull());
  expect(m.create).toHaveBeenCalledOnce();
  expect(m.toast).toHaveBeenCalledWith(expect.objectContaining({ variant: "destructive", description: expect.stringContaining("refused") }));
});
