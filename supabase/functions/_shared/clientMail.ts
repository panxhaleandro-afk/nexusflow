// Sends one e-mail to a client and records what is known about it. Service-role code: every reference is checked here.
import { type FirmScope, firmOwnerFor, firmScope } from "./firmAccess.ts";
import { type Http, type MailResult, sender, sendMail, UNFILLED_FIELD } from "./mailer.ts";

// deno-lint-ignore no-explicit-any
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = any;
export const MAIL_DAILY_LIMIT = 100;
const MAX_ATTACHMENT = 10 * 1024 * 1024;
/** The mail service remembers a key for 24 hours; after that a repeat could arrive twice. */
const KEY_LIFETIME_MS = 23 * 3_600_000;
const EMAIL = /^[^\s@<>",;]+@[^\s@<>",;]+\.[^\s@<>",;]{2,}$/;

export interface MailInput {
  requestId: string; clientId: string; subject: string; body: string;
  templateId?: string | null; deadlineId?: string | null; documentId?: string | null; vatSubmissionId?: string | null;
  documentRequestId?: string | null; statusMonth?: string | null;
}
export interface MailReply { code: number; id?: string; status?: string; error?: string | null }
interface Context { db: Db; http: Http; apiKey?: string; now?: Date }
interface Row {
  id: string; client_id: string; created_by: string; subject: string; body: string; recipient_email: string; status: string;
  request_id: string | null; sent_at: string; document_id: string | null; error: string | null;
}

export interface VerifiedSender { from: string; replyTo: string | null }
/** The firm's own domain, once verified. */
export async function verifiedSender(db: Db, owner: string): Promise<VerifiedSender | null> {
  const [row, profile] = await Promise.all([
    db.from("email_senders").select("from_email, status").eq("owner_id", owner).maybeSingle(),
    db.from("company_profiles").select("company_name, email").eq("user_id", owner).maybeSingle(),
  ]);
  if (row.error) throw row.error;
  if (profile.error) throw profile.error;
  if (row.data?.status !== "verified") return null;
  return { from: sender(profile.data?.company_name, row.data.from_email), replyTo: EMAIL.test(profile.data?.email ?? "") ? profile.data.email : null };
}

/** Counts one mail for the firm. Refuses when the counter is unreachable. */
export async function takeMail(db: Db, owner: string): Promise<string | null> {
  const { data, error } = await db.rpc("consume_email_quota", { _owner: owner, _limit: MAIL_DAILY_LIMIT });
  if (error) console.error("E-mail counter failed:", error.message);
  return data === true && !error ? null : error ? "Envoi momentanément indisponible. Réessayez plus tard." : "Limite quotidienne d'e-mails du cabinet atteinte. Réessayez demain.";
}

/** The firm that acts for a client, as shown to that client. */
export async function firmFor(db: Db, scope: FirmScope, worker: string, clientOwner: string): Promise<string> {
  const { data, error } = await db.from("company_profiles").select("company_name").eq("user_id", firmOwnerFor(scope.firms, worker, clientOwner)).maybeSingle();
  if (error) throw error;
  return data?.company_name?.trim() || "Votre comptable";
}

const refuse = (code: number, error: string): MailReply => ({ code, error });
const report = (row: Pick<Row, "id" | "status" | "error">): MailReply => ({ code: 200, id: row.id, status: row.status, error: row.error });

async function loadAttachment(db: Db, scope: FirmScope, clientId: string, documentId: string): Promise<{ refused?: MailReply; file?: { filename: string; content: string } }> {
  const { data: doc } = await db.from("documents").select("id, client_id, created_by, file_path, file_name").eq("id", documentId).maybeSingle();
  if (!doc || doc.client_id !== clientId || !scope.managed.has(doc.created_by) || !scope.managed.has(doc.file_path.split("/")[0])) return { refused: refuse(404, "Document introuvable pour ce client") };
  const { data: file, error } = await db.storage.from("client-documents").download(doc.file_path);
  if (error || !file) return { refused: refuse(404, "Document introuvable") };
  if (file.size > MAX_ATTACHMENT) return { refused: refuse(413, "Pièce jointe trop lourde (10 Mo maximum)") };
  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return { file: { filename: String(doc.file_name), content: btoa(binary) } };
}

export async function sendClientMail(ctx: Context, userId: string, input: MailInput | { retryId: string }): Promise<MailReply> {
  const { db, http, apiKey, now = new Date() } = ctx;
  if ("body" in input && UNFILLED_FIELD.test(`${input.subject}\n${input.body}`)) {
    return refuse(422, "Complétez d'abord les champs entre accolades {{…}}");
  }
  const scope = await firmScope(db, userId);

  let row: Row | null = null;
  if ("retryId" in input) {
    row = (await db.from("client_correspondence").select("*").eq("id", input.retryId).maybeSingle()).data;
    if (!row?.request_id || !scope.managed.has(row.created_by)) return refuse(404, "E-mail introuvable");
  } else {
    row = (await db.from("client_correspondence").select("*").eq("request_id", input.requestId).maybeSingle()).data;
    if (row && row.created_by !== userId) return refuse(404, "E-mail introuvable");
  }
  if (row && !["sending", "failed"].includes(row.status)) return report(row);
  if (row?.status === "sending" && now.getTime() - Date.parse(row.sent_at) > KEY_LIFETIME_MS) {
    return refuse(409, "Le résultat du premier envoi est inconnu. Vérifiez auprès du client avant de composer un nouvel e-mail.");
  }

  const clientId = row?.client_id ?? (input as MailInput).clientId;
  const { data: client } = await db.from("clients").select("id, email, created_by").eq("id", clientId).maybeSingle();
  if (!client || !scope.peers.has(client.created_by)) return refuse(404, "Client introuvable");
  // An unanswered mail must be repeated unchanged; after a refusal the address may have been corrected.
  const to = row?.status === "sending" ? row.recipient_email : String(client.email ?? "").trim();
  if (!EMAIL.test(to)) return refuse(422, "Ce client n'a pas d'adresse e-mail valable");

  if (!row) {
    const { deadlineId, vatSubmissionId, documentRequestId } = input as MailInput;
    if (deadlineId) {
      const { data } = await db.from("deadlines").select("id, client_id, created_by").eq("id", deadlineId).maybeSingle();
      if (!data || data.client_id !== clientId || !scope.peers.has(data.created_by)) return refuse(404, "Échéance introuvable pour ce client");
    }
    if (vatSubmissionId) {
      const { data } = await db.from("vat_submissions").select("id, client_id, created_by").eq("id", vatSubmissionId).maybeSingle();
      if (!data || data.client_id !== clientId || data.created_by !== userId) return refuse(404, "Déclaration introuvable pour ce client");
    }
    if (documentRequestId) {
      const { data } = await db.from("document_requests").select("id, client_id, created_by").eq("id", documentRequestId).maybeSingle();
      if (!data || data.client_id !== clientId || !scope.peers.has(data.created_by)) return refuse(404, "Demande introuvable pour ce client");
    }
  }
  const documentId = row ? row.document_id : (input as MailInput).documentId;
  const attachment = documentId ? await loadAttachment(db, scope, clientId, documentId) : {};
  if (attachment.refused) return attachment.refused;

  const owner = firmOwnerFor(scope.firms, row?.created_by ?? userId, client.created_by);
  const from = await verifiedSender(db, owner);
  if (!from) return refuse(409, "Le domaine d'envoi du cabinet n'est pas encore vérifié (Paramètres → E-mails)");
  const limit = await takeMail(db, owner);
  if (limit) return refuse(429, limit);

  // Saved before it is sent, so a mail can never leave without a trace.
  if (row) {
    const { data } = await db.from("client_correspondence").update({ status: "sending", error: null, recipient_email: to, ...(row.status === "failed" ? { sent_at: now.toISOString() } : {}) })
      .eq("id", row.id).eq("status", row.status).select("*");
    if (!data?.length) return refuse(409, "Cet e-mail est déjà en cours d'envoi");
    row = data[0] as Row;
  } else {
    const m = input as MailInput;
    const { data, error } = await db.from("client_correspondence").insert({
      client_id: clientId, created_by: userId, subject: m.subject, body: m.body, recipient_email: to, status: "sending", request_id: m.requestId, sent_at: now.toISOString(),
      template_id: m.templateId ?? null, deadline_id: m.deadlineId ?? null, document_id: m.documentId ?? null, vat_submission_id: m.vatSubmissionId ?? null,
      document_request_id: m.documentRequestId ?? null, status_month: m.statusMonth ?? null,
    }).select("*").single();
    if (error?.code === "23505") return refuse(409, "Cet e-mail est déjà en cours d'envoi");
    if (error) { console.error("Correspondence not saved:", error.message); return refuse(500, "Enregistrement impossible, rien n'a été envoyé"); }
    row = data as Row;
  }

  const result = await sendMail(http, apiKey, `mail-${row.id}`, { ...from, to, subject: row.subject, text: row.body, correspondenceId: row.id, attachment: attachment.file });
  return await saveResult(db, row.id, result);
}

async function saveResult(db: Db, id: string, result: MailResult): Promise<MailReply> {
  const status = result.status === "unknown" ? "sending" : result.status;
  const values = result.status === "sent" ? { status, provider_id: result.id, error: null } : { status, error: result.error };
  // Only while it is still "sending": a delivery report may have been faster.
  const { error } = await db.from("client_correspondence").update(values).eq("id", id).eq("status", "sending");
  if (error) console.error("Result of e-mail not saved:", id, error.message);
  return { code: 200, id, status, error: result.status === "sent" ? null : result.error };
}

/** What a report may change. Reports can arrive twice or in the wrong order, so a status never goes back. */
const EVENTS: Record<string, { status: string; from: string[] }> = {
  "email.sent": { status: "sent", from: ["sending", "failed"] },
  "email.delivered": { status: "delivered", from: ["sending", "failed", "sent"] },
  "email.failed": { status: "failed", from: ["sending", "sent"] },
  "email.suppressed": { status: "bounced", from: ["sending", "failed", "sent"] },
  "email.bounced": { status: "bounced", from: ["sending", "failed", "sent", "delivered"] },
  "email.complained": { status: "complained", from: ["sending", "failed", "sent", "delivered"] },
};
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export interface MailEvent {
  type: string; created_at?: string;
  data?: { email_id?: string; tags?: Record<string, string>; bounce?: { message?: string }; failed?: { reason?: string } };
}
/** "retry": the row is not there yet, so the service should repeat the report. */
export async function applyMailEvent(db: Db, event: MailEvent, now = new Date()): Promise<"applied" | "ignored" | "retry"> {
  const rule = EVENTS[event.type], id = event.data?.tags?.correspondence;
  if (!rule || !id || !UUID.test(id)) return "ignored";
  const { data: row, error } = await db.from("client_correspondence").select("id, status").eq("id", id).maybeSingle();
  if (error) throw error;
  if (!row) return now.getTime() - Date.parse(event.created_at ?? "") < 10 * 60_000 ? "retry" : "ignored";
  if (!rule.from.includes(row.status)) return "ignored";
  const reason = (event.data?.bounce?.message ?? event.data?.failed?.reason)?.slice(0, 500) ?? null;
  const saved = await db.from("client_correspondence").update({ status: rule.status, error: reason, provider_id: event.data?.email_id ?? null }).eq("id", id).in("status", rule.from);
  if (saved.error) throw saved.error;
  return "applied";
}
