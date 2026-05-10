import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { Toaster } from "@/components/ui/toaster";

const signInMock = vi.fn();
const listFactorsMock = vi.fn();

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      signInWithPassword: (...a: any[]) => signInMock(...a),
      mfa: { listFactors: () => listFactorsMock() },
      getUser: () => Promise.resolve({ data: { user: null } }),
    },
    from: () => ({
      select: () => ({
        eq: () => ({ maybeSingle: () => Promise.resolve({ data: null }) }),
        limit: () => ({ maybeSingle: () => Promise.resolve({ data: null }) }),
      }),
    }),
  },
}));

vi.mock("@/hooks/usePageMeta", () => ({ usePageMeta: () => {} }));

import Login from "@/pages/Login";

function renderLogin() {
  return render(
    <MemoryRouter>
      <Login />
      <Toaster />
    </MemoryRouter>
  );
}

describe("Login page", () => {
  beforeEach(() => {
    signInMock.mockReset();
    listFactorsMock.mockReset();
    listFactorsMock.mockResolvedValue({ data: { totp: [] } });
  });

  it("renders email and password fields", () => {
    renderLogin();
    expect(screen.getByLabelText(/email/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/password/i)).toBeInTheDocument();
  });

  it("shows validation error for invalid email", async () => {
    const user = userEvent.setup();
    renderLogin();
    await user.type(screen.getByLabelText(/email/i), "not-an-email");
    await user.type(screen.getByLabelText(/password/i), "secret123");
    await user.click(screen.getByRole("button", { name: /sign in/i }));
    expect(await screen.findByText(/Adresse email invalide/i)).toBeInTheDocument();
    expect(signInMock).not.toHaveBeenCalled();
  });

  it("calls signInWithPassword on valid submit", async () => {
    const user = userEvent.setup();
    signInMock.mockResolvedValue({ data: { session: {} }, error: null });
    renderLogin();
    await user.type(screen.getByLabelText(/email/i), "user@example.com");
    await user.type(screen.getByLabelText(/password/i), "secret123");
    await user.click(screen.getByRole("button", { name: /sign in/i }));
    expect(signInMock).toHaveBeenCalledWith({ email: "user@example.com", password: "secret123" });
  });

  it("displays error toast when login fails", async () => {
    const user = userEvent.setup();
    signInMock.mockResolvedValue({ data: null, error: { message: "Invalid credentials" } });
    renderLogin();
    await user.type(screen.getByLabelText(/email/i), "user@example.com");
    await user.type(screen.getByLabelText(/password/i), "wrongpass");
    await user.click(screen.getByRole("button", { name: /sign in/i }));
    expect(await screen.findByText(/Invalid credentials/i)).toBeInTheDocument();
  });
});
