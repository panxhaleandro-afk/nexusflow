// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { sendClientMail, applyMailEvent, type MailInput } from "../../supabase/functions/_shared/clientMail";
import { addDomain, checkDomain, managedOwner, removeDomain, updateDomainStatus } from "../../supabase/functions/_shared/emailDomain";
import { sendMail } from "../../supabase/functions/_shared/mailer";
import { firmScope } from "../../supabase/functions/_shared/firmAccess";
import { verifySvix } from "../../supabase/functions/_shared/svix";

type Row = Record<string, any>;
/** Tables in memory, with the unique keys the database enforces. */
function fakeDb(tables: Record<string, Row[]>, limit = 100) {
  const unique: Record<string, string[]> = { client_correspondence: ["request_id"], email_senders: ["owner_id", "domain"] };
  let used = 0;
  return {
    tables,
    rpc: async () => ({ data: ++used <= limit, error: null }),
    storage: { from: () => ({ download: async () => ({ data: new Blob(["%PDF"]), error: null }) }) },
    from: (name: string) => {
      const rows = (tables[name] ??= []);
      const tests: ((r: Row) => boolean)[] = [];
      let act: () => { data: any; error: any } = () => ({ data: rows.filter((r) => tests.every((t) => t(r))).map((r) => ({ ...r })), error: null });
      const one = async () => { const r = act(); return { data: Array.isArray(r.data) ? r.data[0] ?? null : r.data, error: r.error }; };
      const q: any = {
        select: () => q, limit: () => q,
        eq: (c: string, v: unknown) => (tests.push((r) => r[c] === v), q),
        in: (c: string, v: unknown[]) => (tests.push((r) => v.includes(r[c])), q),
        insert: (v: Row) => {
          act = () => {
            if (unique[name]?.some((k) => v[k] != null && rows.some((r) => r[k] === v[k]))) return { data: null, error: { code: "23505", message: "duplicate" } };
            const row = { id: `00000000-0000-4000-8000-${String(rows.length + 1).padStart(12, "0")}`, error: null, provider_id: null, ...v };
            rows.push(row);
            return { data: [{ ...row }], error: null };
          };
          return q;
        },
        update: (v: Row) => { act = () => { const hit = rows.filter((r) => tests.every((t) => t(r))); hit.forEach((r) => Object.assign(r, v)); return { data: hit.map((r) => ({ ...r })), error: null }; }; return q; },
        delete: () => { act = () => { tables[name] = rows.filter((r) => !tests.every((t) => t(r))); return { data: [], error: null }; }; return q; },
        single: one, maybeSingle: one,
        then: (ok: any, no: any) => Promise.resolve().then(() => act()).then(ok, no),
      };
      return q;
    },
  };
}

const NOW = new Date("2026-12-22T10:00:00Z");
const firm = () => ({
  firms: [{ id: "f1", owner_id: "anna" }, { id: "f2", owner_id: "olga" }],
  firm_members: [{ firm_id: "f1", user_id: "bram", role: "collaborator", status: "active" }, { firm_id: "f1", user_id: "carl", role: "admin", status: "active" }],
  clients: [{ id: "c1", created_by: "anna", email: "client@one.be" }, { id: "c2", created_by: "olga", email: "client@two.be" }, { id: "c3", created_by: "anna", email: null }],
  company_profiles: [{ user_id: "anna", company_name: 'Cabinet "Anna"', email: "bureau@anna.be" }],
  email_senders: [{ owner_id: "anna", domain: "anna.be", from_email: "info@anna.be", status: "verified", provider_id: "dom1" }],
  documents: [{ id: "doc1", client_id: "c1", created_by: "bram", file_path: "bram/c1/vat/a.pdf", file_name: "a.pdf" }, { id: "doc2", client_id: "c2", created_by: "olga", file_path: "olga/c2/b.pdf", file_name: "b.pdf" }],
  deadlines: [{ id: "d1", client_id: "c1", created_by: "anna" }, { id: "d2", client_id: "c2", created_by: "olga" }],
  vat_submissions: [{ id: "v1", client_id: "c1", created_by: "bram" }, { id: "v2", client_id: "c1", created_by: "anna" }],
}) as Record<string, Row[]>;
const answer = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
const input = (over: Partial<MailInput> = {}): MailInput => ({ requestId: "r1", clientId: "c1", subject: "Votre TVA", body: "Bonjour", ...over });

let db: ReturnType<typeof fakeDb>;
let http: ReturnType<typeof vi.fn>;
const send = (over: Partial<MailInput> = {}, uid = "bram") => sendClientMail({ db, http: http as never, apiKey: "key", now: NOW }, uid, input(over));
const mails = () => db.tables.client_correspondence ?? [];
const sentBody = (call = 0) => JSON.parse((http.mock.calls[call][1] as RequestInit).body as string);
const sentKey = (call = 0) => ((http.mock.calls[call][1] as RequestInit).headers as Record<string, string>)["Idempotency-Key"];
beforeEach(() => { db = fakeDb(firm()); http = vi.fn(async () => answer(200, { id: "re_1" })); });

describe("sending to a client", () => {
  it("uses the firm's domain, the address in the client file and the profile's reply address", async () => {
    expect(await send()).toMatchObject({ code: 200, status: "sent" });
    expect(sentBody()).toMatchObject({ from: '"Cabinet Anna" <info@anna.be>', to: ["client@one.be"], reply_to: "bureau@anna.be", subject: "Votre TVA", text: "Bonjour", tags: [{ name: "correspondence", value: mails()[0].id }] });
    expect(mails()).toEqual([expect.objectContaining({ status: "sent", provider_id: "re_1", created_by: "bram", recipient_email: "client@one.be", client_id: "c1" })]);
  });

  it("sends one mail for the same request, however often it is asked", async () => {
    await send();
    expect(await send()).toMatchObject({ code: 200, status: "sent" });
    expect(http).toHaveBeenCalledTimes(1);
    expect(mails()).toHaveLength(1);
  });

  it("keeps an unanswered mail open and repeats it with the same key and content", async () => {
    http.mockRejectedValueOnce(new DOMException("timed out", "TimeoutError"));
    expect(await send()).toMatchObject({ code: 200, status: "sending" });
    const id = mails()[0].id;
    db.tables.clients[0].email = "new@one.be";
    expect(await sendClientMail({ db, http: http as never, apiKey: "key", now: NOW }, "bram", { retryId: id })).toMatchObject({ status: "sent" });
    expect(sentKey(1)).toBe(sentKey(0));
    expect(sentBody(1)).toEqual(sentBody(0));
    expect(mails()).toHaveLength(1);
  });

  it("does not repeat an unanswered mail once the key has expired", async () => {
    http.mockRejectedValueOnce(new Error("network"));
    await send();
    const late = new Date(NOW.getTime() + 24 * 3_600_000);
    expect(await sendClientMail({ db, http: http as never, apiKey: "key", now: late }, "bram", { retryId: mails()[0].id })).toMatchObject({ code: 409 });
    expect(http).toHaveBeenCalledTimes(1);
  });

  it("shows a refusal as failed and retries it to the corrected address", async () => {
    http.mockResolvedValueOnce(answer(422, { name: "validation_error", message: "Invalid `to`" }));
    expect(await send()).toMatchObject({ code: 200, status: "failed" });
    expect(mails()[0].error).toBeTruthy();
    db.tables.clients[0].email = "right@one.be";
    expect(await sendClientMail({ db, http: http as never, apiKey: "key", now: NOW }, "bram", { retryId: mails()[0].id })).toMatchObject({ status: "sent" });
    expect(sentBody(1).to).toEqual(["right@one.be"]);
    expect(mails()[0]).toMatchObject({ status: "sent", error: null, recipient_email: "right@one.be" });
  });

  it.each([
    ["a client of another firm", { clientId: "c2" }, 404],
    ["a client without an address", { clientId: "c3" }, 422],
    ["an attachment of another client", { documentId: "doc2" }, 404],
    ["a deadline of another client", { deadlineId: "d2" }, 404],
    ["a colleague's VAT return", { vatSubmissionId: "v2" }, 404],
  ])("refuses %s before anything is saved or sent", async (_, over, code) => {
    expect(await send(over)).toMatchObject({ code });
    expect(http).not.toHaveBeenCalled();
    expect(mails()).toHaveLength(0);
  });

  it("never sends a template field that was not filled in", async () => {
    expect(await sendClientMail({ db, http: http as never, apiKey: "key", now: NOW }, "bram", { requestId: "r-field", clientId: "c1", subject: "Documents pour {{deadline_title}}", body: "Bonjour" })).toMatchObject({ code: 422 });
    expect(http).not.toHaveBeenCalled();
    expect(mails()).toHaveLength(0);
  });
  it("refuses an unverified domain", async () => {
    db.tables.email_senders[0].status = "pending";
    expect(await send()).toMatchObject({ code: 409 });
    expect(http).not.toHaveBeenCalled();
  });

  it("stops at the daily limit", async () => {
    db = fakeDb(firm(), 1);
    await send();
    expect(await send({ requestId: "r2" })).toMatchObject({ code: 429 });
    expect(http).toHaveBeenCalledTimes(1);
    expect(mails()).toHaveLength(1);
  });

  it("attaches the client's own document", async () => {
    await send({ documentId: "doc1" });
    expect(sentBody().attachments).toEqual([{ filename: "a.pdf", content: btoa("%PDF") }]);
  });

  it("lets only the author or a firm manager retry", async () => {
    http.mockResolvedValue(answer(500, {}));
    await send({}, "anna");
    const retry = (uid: string) => sendClientMail({ db, http: http as never, apiKey: "key", now: NOW }, uid, { retryId: mails()[0].id });
    expect(await retry("bram")).toMatchObject({ code: 404 });
    expect(await retry("olga")).toMatchObject({ code: 404 });
    expect(await retry("carl")).toMatchObject({ code: 200, status: "sending" });
  });
});

describe("answers of the mail service", () => {
  const mail = { from: "a@a.be", to: "b@b.be", subject: "s", text: "t" };
  it.each([[200, "sent"], [403, "failed"], [422, "failed"], [429, "failed"], [409, "unknown"], [500, "unknown"], [503, "unknown"]])("HTTP %i is %s", async (code, status) => {
    expect(await sendMail(async () => answer(code, code === 200 ? { id: "x" } : { message: "m" }), "key", "k", mail)).toMatchObject({ status });
  });
  it("never calls out without a key", async () => {
    expect(await sendMail(http as never, undefined, "k", mail)).toMatchObject({ status: "failed" });
    expect(http).not.toHaveBeenCalled();
  });
});

describe("delivery reports", () => {
  const event = (type: string, over = {}) => ({ type, created_at: NOW.toISOString(), data: { email_id: "re_1", tags: { correspondence: mails()[0]?.id }, ...over } });
  it("moves forward only", async () => {
    await send();
    expect(await applyMailEvent(db, event("email.delivered"), NOW)).toBe("applied");
    expect(mails()[0].status).toBe("delivered");
    await applyMailEvent(db, event("email.sent"), NOW);
    expect(mails()[0].status).toBe("delivered");
    await applyMailEvent(db, event("email.bounced", { bounce: { message: "mailbox unavailable" } }), NOW);
    expect(mails()[0]).toMatchObject({ status: "bounced", error: "mailbox unavailable" });
    await applyMailEvent(db, event("email.delivered"), NOW);
    expect(mails()[0].status).toBe("bounced");
  });
  it("settles a mail whose answer was lost", async () => {
    http.mockRejectedValueOnce(new Error("network"));
    await send();
    await applyMailEvent(db, event("email.delivered"), NOW);
    expect(mails()[0]).toMatchObject({ status: "delivered", provider_id: "re_1" });
  });
  it("ignores other mails, and asks to repeat a report that came too early", async () => {
    expect(await applyMailEvent(db, { type: "email.delivered", created_at: NOW.toISOString(), data: { email_id: "x" } }, NOW)).toBe("ignored");
    const early = { type: "email.delivered", created_at: NOW.toISOString(), data: { email_id: "x", tags: { correspondence: "3f0e8a52-0000-4000-8000-000000000000" } } };
    expect(await applyMailEvent(db, early, NOW)).toBe("retry");
    expect(await applyMailEvent(db, early, new Date(NOW.getTime() + 3_600_000))).toBe("ignored");
  });
});

describe("signature of a report", () => {
  // Example published by Svix, which signs these reports.
  const secret = "whsec_MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLaSw", body = '{"test": 2432232314}';
  const headers = { id: "msg_p5jXN8AQM9LWM0D4loKWxJek", timestamp: "1614265330", signature: "v1,g0hM9SsE+OTPJTGt/tmIKtSyZlE3uFJELVlNIOLJ1OE=" };
  const at = new Date(1614265330_000);
  it("accepts the real one, also next to an older signature", async () => {
    expect(await verifySvix(secret, headers, body, at)).toBe(true);
    expect(await verifySvix(secret, { ...headers, signature: `v1,AAAA ${headers.signature}` }, body, at)).toBe(true);
  });
  it("refuses a changed text, another secret, an old report and missing headers", async () => {
    expect(await verifySvix(secret, headers, body.replace("2", "3"), at)).toBe(false);
    expect(await verifySvix("whsec_" + btoa("another secret"), headers, body, at)).toBe(false);
    expect(await verifySvix(secret, headers, body, new Date(at.getTime() + 6 * 60_000))).toBe(false);
    expect(await verifySvix(secret, { id: null, timestamp: null, signature: null }, body, at)).toBe(false);
  });
});

describe("domain of the firm", () => {
  const ctx = () => ({ db, http: http as never, apiKey: "key" });
  const created = { id: "dom9", status: "not_started", records: [{ record: "DKIM", name: "resend._domainkey", type: "TXT", value: "p=1", status: "not_started" }] };
  it("is set by the owner or an admin, never by a collaborator", async () => {
    const owner = async (uid: string) => managedOwner(await firmScope(db, uid), uid);
    expect([await owner("anna"), await owner("carl"), await owner("bram"), await owner("solo")]).toEqual(["anna", "anna", null, "solo"]);
  });
  it("is added in Europe without tracking, and stays unusable until verified", async () => {
    http.mockResolvedValueOnce(answer(201, created));
    expect(await addDomain(ctx(), "olga", "Olga.BE ", "Info@olga.be")).toMatchObject({ code: 200 });
    expect(sentBody()).toMatchObject({ name: "olga.be", region: "eu-west-1", open_tracking: false, click_tracking: false });
    expect(db.tables.email_senders[1]).toMatchObject({ owner_id: "olga", status: "pending", provider_id: "dom9", from_email: "info@olga.be" });
  });
  it.each([["gmail.com", "me@gmail.com"], ["anna.be", "x@anna.be"], ["olga.be", "x@other.be"], ["not a domain", "x@olga.be"]])("refuses %s with sender %s", async (domain, from) => {
    expect((await addDomain(ctx(), "olga", domain, from)).code).toBeGreaterThanOrEqual(400);
    expect(http).not.toHaveBeenCalled();
    expect(db.tables.email_senders).toHaveLength(1);
  });
  it("gives the domain free again when the mail service refuses it", async () => {
    http.mockResolvedValueOnce(answer(403, { message: "domain already exists" }));
    expect((await addDomain(ctx(), "olga", "olga.be", "x@olga.be")).code).toBe(502);
    expect(db.tables.email_senders).toHaveLength(1);
  });
  it("becomes verified only when the mail service says so", async () => {
    db.tables.email_senders[0].status = "pending";
    http.mockResolvedValueOnce(answer(200, {})).mockResolvedValueOnce(answer(200, { ...created, status: "partially_verified" }));
    await checkDomain(ctx(), "anna");
    expect(db.tables.email_senders[0].status).toBe("pending");
    http.mockResolvedValueOnce(answer(200, {})).mockResolvedValueOnce(answer(200, { ...created, status: "verified" }));
    await checkDomain(ctx(), "anna");
    expect(db.tables.email_senders[0].status).toBe("verified");
    await updateDomainStatus(db, { id: "dom1", status: "failed", records: [] });
    expect(db.tables.email_senders[0].status).toBe("failed");
  });
  it("leaves a domain shared with other applications alone at the mail service", async () => {
    db.tables.email_senders[0].provider_id = null;
    expect(await checkDomain(ctx(), "anna")).toMatchObject({ code: 200 });
    expect(db.tables.email_senders[0].status).toBe("verified");
    expect(await removeDomain(ctx(), "anna")).toMatchObject({ code: 200 });
    expect(db.tables.email_senders).toHaveLength(0);
    expect(http).not.toHaveBeenCalled();
  });
  it("cannot check a domain whose creation was cut off", async () => {
    Object.assign(db.tables.email_senders[0], { provider_id: null, status: "pending" });
    expect((await checkDomain(ctx(), "anna")).code).toBe(404);
  });
});
