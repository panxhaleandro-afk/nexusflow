import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ProtectedRoute } from "./ProtectedRoute";

const state = vi.hoisted(() => ({ aal: "aal1", signedIn: true, listFactors: vi.fn() }));
vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({
    loading: false,
    signOut: vi.fn(),
    user: state.signedIn ? { id: "u" } : null,
    session: state.signedIn ? { access_token: `h.${btoa(JSON.stringify({ aal: state.aal }))}.s` } : null,
  }),
}));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: { mfa: { listFactors: state.listFactors } } } }));
vi.mock("@/components/MfaChallenge", () => ({ MfaChallenge: () => <p>code</p> }));

const open = () => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retryDelay: 0 } } })}>
    <MemoryRouter><ProtectedRoute><p>secret</p></ProtectedRoute></MemoryRouter>
  </QueryClientProvider>,
);

describe("ProtectedRoute", () => {
  beforeEach(() => {
    state.aal = "aal1"; state.signedIn = true;
    state.listFactors.mockReset().mockResolvedValue({ data: { all: [{ status: "verified" }] }, error: null });
  });
  it("asks for the code instead of showing the page after a password-only login", async () => {
    open();
    expect(screen.queryByText("secret")).toBeNull();
    expect(await screen.findByText("code")).toBeTruthy();
    expect(screen.queryByText("secret")).toBeNull();
  });
  it("opens once the session has the second factor", () => {
    state.aal = "aal2"; open();
    expect(screen.getByText("secret")).toBeTruthy();
  });
  it("opens for users without two-factor login", async () => {
    state.listFactors.mockResolvedValue({ data: { all: [] }, error: null }); open();
    expect(await screen.findByText("secret")).toBeTruthy();
  });
  it("stays closed when the check fails", async () => {
    state.listFactors.mockResolvedValue({ data: null, error: new Error("down") }); open();
    expect(await screen.findByText("Réessayer")).toBeTruthy();
    expect(screen.queryByText("secret")).toBeNull();
  });
  it("shows nothing to signed-out visitors", () => {
    state.signedIn = false; open();
    expect(screen.queryByText("secret")).toBeNull();
  });
});
