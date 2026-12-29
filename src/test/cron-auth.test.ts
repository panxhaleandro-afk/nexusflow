// @vitest-environment node
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("https://esm.sh/@supabase/supabase-js@2.45.0", () => ({ createClient: vi.fn() }));

// Server code: loaded by path, so the type check of the app does not read its Deno imports.
const authFile = "../../supabase/functions/_shared/auth.ts";
let requireCron: (req: Request) => Response | null;
let env: Record<string, string>;

const call = (headers: Record<string, string> = {}) => requireCron(new Request("https://example.test", { method: "POST", headers }))?.status ?? "accepted";
const bearer = (key: string) => call({ Authorization: `Bearer ${key}` });

describe("scheduled jobs", () => {
  beforeAll(async () => {
    vi.stubGlobal("Deno", { env: { get: (name: string) => env[name] } });
    ({ requireCron } = await import(/* @vite-ignore */ authFile));
  });
  beforeEach(() => {
    vi.stubGlobal("Deno", { env: { get: (name: string) => env[name] } });
    env = { SUPABASE_ANON_KEY: "public", SUPABASE_SERVICE_ROLE_KEY: "service", LOVABLE_CRON_SECRET: "current" };
  });
  afterEach(() => vi.unstubAllGlobals());

  it("are accepted with the platform's cron secret, also while it is being replaced", () => {
    expect(bearer("current")).toBe("accepted");
    expect(bearer("previous")).toBe(401);
    env.LOVABLE_CRON_SECRET_PREVIOUS = "previous";
    expect(bearer("previous")).toBe("accepted");
  });
  it("are still accepted with the service key or our own secret", () => {
    env.CRON_SECRET = "own";
    expect(bearer("service")).toBe("accepted");
    expect(call({ "x-cron-secret": "own" })).toBe("accepted");
  });
  it("are refused with the site's public key, a wrong key or no key", () => {
    expect(bearer("public")).toBe(401);
    expect(bearer("wrong")).toBe(401);
    expect(bearer("")).toBe(401);
    expect(call()).toBe(401);
  });
  it("are refused, not opened, when no secret is configured", () => {
    env = {};
    expect(bearer("undefined")).toBe(401);
    expect(bearer("current")).toBe(401);
    expect(call({ "x-cron-secret": "" })).toBe(401);
  });
});
