import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: () => ({ select: async () => ({ error: null }) }),
    auth: { getSession: async () => ({ error: null }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) },
  },
}));
vi.mock("@/components/PublicNavbar", () => ({ default: () => null }));
vi.mock("@/components/PublicFooter", () => ({ default: () => null }));

import StatusPage from "@/pages/StatusPage";

const show = (answer: (path: string) => number) => {
  vi.stubGlobal("fetch", vi.fn(async (url: string) => new Response(null, { status: answer(String(url)) })));
  render(<MemoryRouter><StatusPage /></MemoryRouter>);
};

describe("status page", () => {
  afterEach(() => vi.unstubAllGlobals());

  // The current public key may not list the API root: that address answers 401 on a healthy platform.
  it("reports a healthy platform as working", async () => {
    show((url) => (url.endsWith("/rest/v1/") ? 401 : 200));
    expect(await screen.findByText("Tous les systèmes sont opérationnels")).toBeInTheDocument();
  });
  it("still reports an API that fails", async () => {
    show(() => 503);
    expect(await screen.findByText("HTTP 503")).toBeInTheDocument();
  });
});
