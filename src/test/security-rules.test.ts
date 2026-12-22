import { describe, expect, it, vi } from "vitest";
import { needsSecondFactor, sessionAal } from "../../supabase/functions/_shared/mfa";
import { canReadReceipt, firmScope } from "../../supabase/functions/_shared/firmAccess";
import { takeAiCall } from "../../supabase/functions/_shared/aiQuota";
import { SPF_VA_IBAN, SPF_VAT_IBAN, isValidIban, resolveSpfIban } from "@/lib/vat/spfAccounts";
import { buildEpcPayload } from "@/lib/vat/epcQr";
import { functionErrorMessage } from "@/lib/functionError";

const token = (claims: object) => `h.${btoa(JSON.stringify(claims)).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_")}.s`;

describe("second factor", () => {
  const verified = [{ status: "verified" }];
  it("is required for a password-only session with a verified factor", () => {
    expect(needsSecondFactor(verified, token({ aal: "aal1" }))).toBe(true);
    expect(needsSecondFactor(verified, token({ aal: "aal2" }))).toBe(false);
  });
  it("does not lock out users without a verified factor", () => {
    expect(needsSecondFactor([{ status: "unverified" }], token({ aal: "aal1" }))).toBe(false);
    expect(needsSecondFactor(undefined, token({ aal: "aal1" }))).toBe(false);
  });
  it("treats an unreadable or unlabelled token as password-only", () => {
    expect(sessionAal("broken")).toBe("aal1");
    expect(sessionAal(token({ name: "é?~" }))).toBe("aal1");
  });
});

type Row = Record<string, string | null>;
function database(tables: Record<string, Row[]>) {
  return {
    from: (table: string) => {
      let rows = tables[table] ?? [];
      const q = {
        select: () => q,
        eq: (k: string, v: string) => { rows = rows.filter((r) => r[k] === v); return q; },
        in: (k: string, v: string[]) => { rows = rows.filter((r) => v.includes(r[k] as string)); return q; },
        then: (ok: (r: { data: Row[]; error: null }) => unknown) => Promise.resolve({ data: rows, error: null }).then(ok),
      };
      return q;
    },
  };
}

describe("firm scope used by service-role code", () => {
  const member = (user_id: string, role: string, status = "active") => ({ firm_id: "f", user_id, role, status });
  const db = database({
    firms: [{ id: "f", owner_id: "owner" }, { id: "g", owner_id: "stranger" }],
    firm_members: [member("partner", "partner"), member("collab", "collaborator"), member("pending", "collaborator", "invited"), member("gone", "collaborator", "removed")],
  });
  it("an owner or partner manages active members only", async () => {
    for (const user of ["owner", "partner"]) expect([...(await firmScope(db, user)).managed].sort()).toEqual(["collab", "owner", "partner"]);
  });
  it("a collaborator shares clients but manages only their own data", async () => {
    const scope = await firmScope(db, "collab");
    expect([...scope.peers].sort()).toEqual(["collab", "owner", "partner"]);
    expect([...scope.managed]).toEqual(["collab"]);
  });
  it("an unanswered invitation gives nothing in either direction", async () => {
    expect([...(await firmScope(db, "pending")).peers]).toEqual(["pending"]);
    expect((await firmScope(db, "owner")).peers.has("pending")).toBe(false);
  });
  it("refuses another firm's expense and a borrowed receipt path", async () => {
    const scope = await firmScope(db, "owner");
    expect(canReadReceipt(scope, { created_by: "collab", document_path: "collab/expenses/a.pdf" })).toBe(true);
    expect(canReadReceipt(scope, { created_by: "owner", document_path: null })).toBe(true);
    expect(canReadReceipt(scope, { created_by: "stranger", document_path: "owner/a.pdf" })).toBe(false);
    expect(canReadReceipt(scope, { created_by: "owner", document_path: "stranger/a.pdf" })).toBe(false);
  });
});

describe("daily AI limit", () => {
  const db = (data: unknown, error: { message: string } | null = null) => ({ rpc: vi.fn(async () => ({ data, error })) });
  it("allows a counted call and refuses past the limit", async () => {
    expect(await takeAiCall(db(true), "u")).toBeNull();
    expect((await takeAiCall(db(false), "u"))?.status).toBe(429);
  });
  it("refuses when the counter cannot be read", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await takeAiCall(db(null, { message: "down" }), "u"))?.status).toBe(503);
  });
  it("shows the server's reason to the user", async () => {
    expect(await functionErrorMessage({ message: "non-2xx", context: { json: async () => ({ error: "Limite atteinte" }) } })).toBe("Limite atteinte");
    expect(await functionErrorMessage(new Error("offline"))).toBe("offline");
  });
});

describe("FPS Finance accounts", () => {
  it("built-in accounts are the official ones and pass the IBAN check", () => {
    expect([SPF_VAT_IBAN, SPF_VA_IBAN]).toEqual(["BE41679200364210", "BE61679200229117"]);
    expect([SPF_VAT_IBAN, SPF_VA_IBAN].every(isValidIban)).toBe(true);
  });
  it("rejects the old advance-payment default, wrong lengths and empty values", () => {
    for (const iban of ["BE61679200400617", "BE4167920036421", "", null]) expect(isValidIban(iban)).toBe(false);
    expect(isValidIban("be41 6792 0036 4210")).toBe(true);
  });
  it("uses the document first, then the firm's setting, then the official account", () => {
    expect(resolveSpfIban("vat", "BE22 6792 0030 0047", SPF_VAT_IBAN)).toBe("BE22679200300047");
    expect(resolveSpfIban("va", null, "BE22679200300047")).toBe("BE22679200300047");
    expect(resolveSpfIban("va", "BE61679200400617", null)).toBe(SPF_VA_IBAN);
  });
  it("replaces the wrong defaults still saved in a profile", () => {
    expect(resolveSpfIban("vat", null, "BE39 6792 0022 9319")).toBe(SPF_VAT_IBAN);
    expect(resolveSpfIban("va", null, "BE61679200400617")).toBe(SPF_VA_IBAN);
  });
  it("never builds a payment QR for an invalid account", () => {
    expect(buildEpcPayload({ name: "SPF", iban: "BE61679200400617", amount: 10 })).toBeNull();
  });
});
