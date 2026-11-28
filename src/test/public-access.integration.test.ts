// @vitest-environment node
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Opt in against the connected backend; all attempted inserts must be rejected.
const live = process.env.RUN_SECURITY_INTEGRATION === "1";
const env = live ? readFileSync(".env", "utf8") : "";
function setting(name: string) {
  return process.env[name] ?? env.match(new RegExp(`^${name}=["']?([^"'\\r\\n]+)`, "m"))?.[1] ?? "";
}
const url = setting("VITE_SUPABASE_URL");
const key = setting("VITE_SUPABASE_PUBLISHABLE_KEY");
async function request(table: string, body?: Record<string, unknown>) {
  if (!url || !key) throw new Error("Backend test configuration is missing");
  return fetch(`${url}/rest/v1/${table}`, {
    method: body ? "POST" : "GET",
    headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
}

describe.skipIf(!live)("public access security integration", () => {
  it.each(["adminpulse_import_records", "adminpulse_import_runs"])("does not expose %s to anonymous callers", async (table) => {
    const response = await request(table);
    expect(response.status).toBe(401);
    expect((await response.json()).code).toBe("42501");
  });

  it("does not let anonymous callers import AdminPulse data", async () => {
    const response = await request("rpc/import_adminpulse", { _kind: "clients", _file_name: "security-test.csv", _rows: [] });
    expect(response.status).toBe(401);
    expect((await response.json()).code).toBe("42501");
  });

  it("exposes maintenance status but no internal settings", async () => {
    const response = await request("app_settings?select=key");
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual([{ key: "maintenance_mode" }]);
  });

  const valid = { name: "Security check", email: "security-regression@example.invalid", message: "Verification" };
  it.each([
    ["blank name", { name: " " }],
    ["long name", { name: "x".repeat(101) }],
    ["invalid email", { email: "not-an-email" }],
    ["long email", { email: `${"x".repeat(250)}@example.com` }],
    ["blank message", { message: " " }],
    ["long message", { message: "x".repeat(2001) }],
    ["caller-supplied timestamp", { created_at: "2000-01-01T00:00:00Z" }],
    ["caller-supplied identifier", { id: "11111111-1111-4111-8111-111111111111" }],
  ])("rejects %s at the backend", async (_label, override) => {
    const response = await request("contact_messages", { ...valid, ...override });
    expect(response.status).toBe(401);
    expect((await response.json()).code).toBe("42501");
  });
});