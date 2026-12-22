import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { FirmInvitationBanner } from "./FirmInvitationBanner";

const rpc = vi.hoisted(() => vi.fn());
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "u" } }) }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc } }));

describe("FirmInvitationBanner", () => {
  beforeEach(() => {
    rpc.mockReset().mockImplementation(async (name: string) => ({
      data: name === "my_firm_invitations" ? [{ id: "i", firm_name: "Cabinet", role: "collaborator", invited_by: "partner@example.com" }] : null, error: null,
    }));
    render(<QueryClientProvider client={new QueryClient()}><FirmInvitationBanner /></QueryClientProvider>);
  });
  it.each([["Accepter", true], ["Refuser", false]])("%s sends the person's own answer", async (button, accept) => {
    expect(await screen.findByText("partner@example.com")).toBeTruthy();
    expect(rpc).not.toHaveBeenCalledWith("respond_firm_invitation", expect.anything());
    fireEvent.click(screen.getByText(button));
    await waitFor(() => expect(rpc).toHaveBeenCalledWith("respond_firm_invitation", { _id: "i", _accept: accept }));
  });
});
