// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_SITE, DOCUMENT_LISTS, followUp, formatDay, reminderMail, requestMail, uploadLink, type Lang } from "../../supabase/functions/_shared/documentRequests";
import { sendDocumentReminders } from "../../supabase/functions/_shared/documentReminders";
import { canHandleRequest, receiveFile, viewRequest } from "../../supabase/functions/_shared/clientUpload";
import { checkUpload } from "../../supabase/functions/_shared/uploadType";
import { firmScope } from "../../supabase/functions/_shared/firmAccess";
import { sendClientMail } from "../../supabase/functions/_shared/clientMail";
import { fakeDb, type Row } from "./fakeDb";

const text = (s: string) => new TextEncoder().encode(s);
const bytes = (...b: number[]) => new Uint8Array(b);

describe("file check", () => {
  const zip = (...names: string[]) => new Uint8Array([0x50, 0x4b, 3, 4, ...text(names.join("\0"))]);
  it.each([
    ["scan.pdf", text("%PDF-1.7 x"), "scan.pdf", "application/pdf"],
    ["photo.JPG", bytes(0xff, 0xd8, 0xff, 0xe0), "photo.JPG", "image/jpeg"],
    ["x.png", bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a), "x.png", "image/png"],
    ["IMG_1.HEIC", new Uint8Array([0, 0, 0, 24, ...text("ftypheic")]), "IMG_1.HEIC", "image/heic"],
    ["b.docx", zip("[Content_Types].xml", "word/document.xml"), "b.docx", "application/octet-stream"],
    ["b.xlsx", zip("[Content_Types].xml", "xl/workbook.xml"), "b.xlsx", "application/octet-stream"],
    ["b.csv", text("date;montant\n1;2"), "b.csv", "application/octet-stream"],
    ["coda.xml", text('\uFEFF<?xml version="1.0"?><Invoice/>'), "coda.xml", "application/octet-stream"],
    ["photo", bytes(0xff, 0xd8, 0xff, 0xe0), "photo.jpg", "image/jpeg"],
    ["photo.pdf", bytes(0xff, 0xd8, 0xff, 0xe0), "photo.pdf.jpg", "image/jpeg"],
  ])("accepts %s", (name, content, saved, type) => {
    expect(checkUpload(name, content)).toEqual({ name: saved, type });
  });
  it.each([
    ["program named pdf", "facture.pdf", text("MZ\x90\0")], ["program", "a.exe", text("MZ")], ["web page", "a.html", text("<html>")],
    ["web page named xml", "a.xml", text("<!DOCTYPE html><html><script>1</script></html>")], ["drawing named xml", "a.xml", text('<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg"/>')],
    ["page inside xml", "a.xml", text('<a><b xmlns="http://www.w3.org/1999/xhtml"/></a>')], ["web page named csv", "a.csv", text(" <html>")], ["program named csv", "a.csv", bytes(77, 90, 0, 0)],
    ["zip", "a.zip", zip("a.txt")], ["zip named docx", "a.docx", zip("a.txt")], ["macro file", "a.docm", zip("[Content_Types].xml", "word/document.xml")],
    ["macros in a docx", "a.docx", zip("[Content_Types].xml", "word/document.xml", "word/vbaProject.bin")], ["old Office file", "a.xls", bytes(0xd0, 0xcf, 0x11, 0xe0)], ["empty", "a.pdf", bytes()],
  ])("refuses a %s", (_, name, content) => {
    expect(checkUpload(name, content)).toBeNull();
  });
});

describe("reminder dates", () => {
  const base = { status: "open", reminders: true, sent_at: "2027-01-02T09:00:00Z", due_date: "2027-01-15", last_contact_on: "2027-01-02", mails_sent: 1 };
  it("follows the agreed rhythm: 3 days before, on the date, every 7 days, 4 at most, then a call", () => {
    const r = { ...base }, sent: string[] = []; let call = "";
    for (let day = Date.parse("2027-01-03"); !call; day += 86_400_000) {
      const today = new Date(day).toISOString().slice(0, 10), next = followUp(r, true, today);
      if (next?.kind === "call") call = today;
      if (next?.kind === "reminder") { sent.push(today); r.last_contact_on = today; r.mails_sent++; }
    }
    expect(sent).toEqual(["2027-01-12", "2027-01-15", "2027-01-22", "2027-01-29"]);
    expect(call).toBe("2027-02-05");
  });
  it("sends one reminder, not several, after days without a run", () => {
    expect(followUp(base, true, "2027-01-20")?.kind).toBe("reminder");
    expect(followUp({ ...base, last_contact_on: "2027-01-20", mails_sent: 2 }, true, "2027-01-21")).toBeNull();
  });
  it("does not remind right after a request sent close to its date", () => {
    expect(followUp({ ...base, last_contact_on: "2027-01-13" }, true, "2027-01-14")).toBeNull();
    expect(followUp({ ...base, last_contact_on: "2027-01-13" }, true, "2027-01-15")?.kind).toBe("reminder");
  });
  it.each([["before the request was sent", { sent_at: null }], ["when switched off", { reminders: false }], ["when complete", { status: "complete" }], ["when cancelled", { status: "cancelled" }]])("stays silent %s", (_, over) => {
    expect(followUp({ ...base, ...over }, true, "2027-03-01")).toBeNull();
  });
  it("stays silent when nothing is missing", () => expect(followUp(base, false, "2027-03-01")).toBeNull());
});

describe("texts", () => {
  it.each([["fr", "Bonjour", "15 janvier 2027"], ["nl", "Dag", "15 januari 2027"], ["en", "Hello", "15 January 2027"]] as const)("writes both e-mails in %s", (lang, hello, date) => {
    const p = { lang: lang as Lang, firm: "Cabinet Anna", due: "2027-01-15", url: "https://x/depot#t", items: [{ label: "Bank", note: "page 2 illegible" }, { label: "Sales", note: null }] };
    for (const m of [requestMail(p), reminderMail(p)]) {
      expect(m.body).toContain(hello); expect(m.body).toContain(date); expect(m.body).toContain("- Bank (page 2 illegible)\n- Sales\n"); expect(m.body).toContain(p.url);
      expect(m.body.trimEnd().endsWith("Cabinet Anna")).toBe(true);
      expect(`${m.subject}${m.body}`).not.toMatch(/undefined|null|\{\{/);
    }
    expect(requestMail(p).subject).not.toBe(reminderMail(p).subject);
  });
  it("does not claim that a document to be sent again was never received", () => {
    const m = reminderMail({ lang: "fr", firm: "A", due: "2027-01-15", url: "u", items: [{ label: "Bank", note: "illisible" }] });
    expect(m.body).toContain("renvoyer"); expect(m.body).not.toContain("pas encore reçu");
  });
  it("writes the first of the month the French way", () => {
    expect([formatDay("2027-01-01", "fr"), formatDay("2027-01-11", "fr"), formatDay("2027-01-01", "nl")]).toEqual(["1er janvier 2027", "11 janvier 2027", "1 januari 2027"]);
  });
  it("offers every standard list in three languages", () => {
    for (const list of Object.values(DOCUMENT_LISTS)) for (const item of list.items) expect([item.fr, item.nl, item.en].every(Boolean)).toBe(true);
  });
  it("keeps the key behind the #, which browsers do not send", () => expect(uploadLink(DEFAULT_SITE, "abc")).toBe("https://nexusflow.b-entelechy.eu/depot#abc"));
});

const NOW = new Date("2027-01-12T07:00:00Z");
const request = (over: Row = {}): Row => ({
  id: "q1", client_id: "c1", created_by: "bram", deadline_id: null, due_date: "2027-01-15", language: "fr", reminders: true, status: "open", sent_at: "2027-01-02T09:00:00Z", last_contact_on: "2027-01-02", mails_sent: 1, reminder_error: null,
  clients: { status: "active", email: "client@one.be", created_by: "anna" }, document_request_links: { token: "tok", expires_on: "2027-03-16" },
  document_request_items: [{ id: "i1", label: "Relevés", position: 0, status: "missing", note: null, documents: [] }, { id: "i2", label: "Ventes", position: 1, status: "received", note: null, documents: [{ id: "doc" }] }], ...over,
});
const tables = (req: Row = request()): Record<string, Row[]> => ({
  firms: [{ id: "f1", owner_id: "anna" }], firm_members: [{ firm_id: "f1", user_id: "bram", role: "collaborator", status: "active" }, { firm_id: "f1", user_id: "carl", role: "collaborator", status: "active" }],
  clients: [{ id: "c1", created_by: "anna", email: "client@one.be" }, { id: "c2", created_by: "anna", email: "client@two.be" }], company_profiles: [{ user_id: "anna", company_name: "Cabinet Anna", email: null }],
  email_senders: [{ owner_id: "anna", from_email: "info@anna.be", status: "verified" }], document_requests: [req], client_correspondence: [], deadlines: [],
});
let http: ReturnType<typeof vi.fn>;
beforeEach(() => { http = vi.fn(async () => new Response(JSON.stringify({ id: "m1" }), { status: 200 })); });
const run = (db: unknown, now = NOW) => sendDocumentReminders({ db, http: http as never, apiKey: "k", now }, "https://nexusflow.b-entelechy.eu");

describe("automatic reminders", () => {
  it("asks only for what is missing and links the mail to the request", async () => {
    const db = fakeDb(tables());
    expect(await run(db)).toEqual({ sent: 1, failed: 0 });
    const mail = db.tables.client_correspondence[0];
    expect(mail).toMatchObject({ status: "sent", document_request_id: "q1", client_id: "c1", recipient_email: "client@one.be" });
    expect(mail.body).toContain("Relevés"); expect(mail.body).not.toContain("Ventes"); expect(mail.body).toContain("https://nexusflow.b-entelechy.eu/depot#tok");
  });
  it("never sends the same reminder twice", async () => {
    const db = fakeDb(tables());
    await run(db); await run(db);
    expect(http).toHaveBeenCalledTimes(1);
  });
  it("tries a refused reminder again", async () => {
    const db = fakeDb(tables());
    http.mockResolvedValueOnce(new Response(JSON.stringify({ message: "no" }), { status: 422 }));
    expect(await run(db)).toEqual({ sent: 0, failed: 1 });
    expect(db.tables.document_requests[0].reminder_error).toBeTruthy();
    expect(await run(db)).toEqual({ sent: 1, failed: 0 });
    expect(db.tables.document_requests[0].reminder_error).toBeNull();
    expect(db.tables.client_correspondence).toHaveLength(1);
  });
  it.each<[string, (t: Record<string, Row[]>) => void]>([
    ["without a verified domain", (t) => { t.email_senders[0].status = "pending"; }],
    ["after a bounce at the same address", (t) => { t.client_correspondence.push({ id: "m", document_request_id: "q1", status: "bounced", recipient_email: "client@one.be" }); }],
    ["while an earlier result is unknown", (t) => { t.client_correspondence.push({ id: "m", document_request_id: "q1", status: "sending", recipient_email: "client@one.be" }); }],
    ["once the requester left the firm", (t) => { t.firm_members = []; }],
  ])("explains why nothing was sent %s", async (_, change) => {
    const t = tables(); change(t);
    const db = fakeDb(t);
    expect(await run(db)).toEqual({ sent: 0, failed: 1 });
    expect(http).not.toHaveBeenCalled();
    expect(db.tables.document_requests[0].reminder_error).toBeTruthy();
  });
  it.each<[string, Row]>([
    ["not sent yet", { sent_at: null }], ["everything received", { document_request_items: [{ id: "i", label: "x", position: 0, status: "received" }] }], ["client no longer active", { clients: { status: "inactive", email: "a@b.be", created_by: "anna" } }],
    ["four reminders sent", { mails_sent: 5 }],
  ])("sends nothing: %s", async (_, over) => {
    expect(await run(fakeDb(tables(request(over))))).toEqual({ sent: 0, failed: 0 });
    expect(http).not.toHaveBeenCalled();
  });
  it("continues with the next request when one fails", async () => {
    const t = tables(request({ client_id: "gone" })); t.document_requests.push(request({ id: "q2" }));
    expect(await run(fakeDb(t))).toEqual({ sent: 1, failed: 1 });
  });
});

describe("mail about a request", () => {
  it("refuses a request of another client", async () => {
    const db = fakeDb(tables());
    const reply = await sendClientMail({ db, http: http as never, apiKey: "k", now: NOW }, "bram", { requestId: "r", clientId: "c2", subject: "s", body: "b", documentRequestId: "q1" });
    expect(reply.code).toBe(404); expect(http).not.toHaveBeenCalled();
  });
});

describe("client page", () => {
  const link = (over: Row = {}, req: Row = {}) => ({ document_request_links: [{ token: "tok", expires_on: "2027-03-16", document_requests: request(req), ...over }], ...tables() });
  it("shows the firm, the list and the date, and nothing else", async () => {
    expect(await viewRequest(fakeDb(link()), "tok", "2027-01-12")).toEqual({
      state: "open", firm: "Cabinet Anna", language: "fr", dueDate: "2027-01-15",
      items: [{ id: "i1", label: "Relevés", status: "missing", note: null, files: 0 }, { id: "i2", label: "Ventes", status: "received", note: null, files: 1 }],
    });
  });
  it.each<[string, Row, Row, string]>([["expired", { expires_on: "2027-01-11" }, {}, "closed"], ["cancelled", {}, { status: "cancelled" }, "closed"], ["finished", {}, { status: "complete" }, "complete"]])("shows no list once %s", async (_, l, r, state) => {
    expect(await viewRequest(fakeDb(link(l, r)), "tok", "2027-01-12")).toEqual({ state, language: "fr" });
  });
  it("knows no invented link", async () => expect(await viewRequest(fakeDb(link()), "nope", "2027-01-12")).toBeNull());

  const store = () => ({ upload: vi.fn(async () => ({ error: null })), remove: vi.fn(async () => ({ error: null })) });
  const receive = (result: string, s: ReturnType<typeof store>, name = "é 1.pdf", content = text("%PDF-1"), token = "tok", itemId = "i1") => {
    const rpc = vi.fn(() => result), db = Object.assign(fakeDb(link(), 100, { register_client_upload: rpc }), { storage: { from: () => s } });
    return receiveFile(db, { token, itemId, name, content }, "2027-01-12").then((reply) => ({ reply, rpc }));
  };
  it("stores a file under the requester's folder", async () => {
    const s = store(), { reply, rpc } = await receive("ok", s);
    expect(reply).toEqual({ code: 200 });
    const [path, , options] = s.upload.mock.calls[0] as unknown as [string, unknown, Row];
    expect(path).toMatch(/^bram\/c1\/requests\/q1\/[0-9a-f-]{36}_e_1\.pdf$/);
    expect(options).toMatchObject({ contentType: "application/pdf", upsert: false });
    expect(rpc).toHaveBeenCalledWith({ _token: "tok", _item: "i1", _path: path, _name: "é 1.pdf" });
  });
  it.each([["closed", 410], ["full", 409], ["accepted", 409]])("removes the file again when the request is %s", async (result, code) => {
    const s = store(), { reply } = await receive(result, s);
    expect(reply.code).toBe(code); expect(s.remove).toHaveBeenCalledTimes(1);
  });
  it.each<[string, string, Uint8Array, string, string, number]>([["a refused type", "a.exe", text("MZ"), "tok", "i1", 415], ["an invented link", "a.pdf", text("%PDF-1"), "nope", "i1", 404], ["a document of another request", "a.pdf", text("%PDF-1"), "tok", "other", 404], ["a file over 20 MB", "a.pdf", new Uint8Array(20 * 1024 * 1024 + 1), "tok", "i1", 413]])("stores nothing for %s", async (_, name, content, token, item, code) => {
    const s = store(), { reply } = await receive("ok", s, name, content, token, item);
    expect(reply.code).toBe(code); expect(s.upload).not.toHaveBeenCalled();
  });
});

describe("who may handle a request", () => {
  const deadline = { assigned_to: "carl", created_by: "anna" };
  it.each([["requester", "bram", null, true], ["firm owner", "anna", null, true], ["assigned colleague", "carl", deadline, true], ["other colleague", "carl", null, false], ["outsider who claims the deadline", "zoe", { assigned_to: "zoe", created_by: "zoe" }, false]])("%s", async (_, uid, d, allowed) => {
    expect(canHandleRequest(await firmScope(fakeDb(tables()), uid as string), uid as string, { created_by: "bram", deadlines: d as Row | null } as never)).toBe(allowed);
  });
});
