// Daily reminders for documents a client has not sent yet. Runs inside invoice-reminders.
import { firmFor, sendClientMail } from "./clientMail.ts";
import { asLang, brusselsDay, followUp, type FollowUpRequest, reminderMail, uploadLink } from "./documentRequests.ts";
import { fetchAll } from "./fetchAll.ts";
import { firmScope } from "./firmAccess.ts";
import type { Http } from "./mailer.ts";
import { stableId } from "./reminders.ts";

// deno-lint-ignore no-explicit-any
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = any;
interface Row extends FollowUpRequest {
  id: string; client_id: string; created_by: string; deadline_id: string | null; language: string; reminder_error: string | null;
  clients: { status: string; email: string | null; created_by: string };
  document_request_links: { token: string; expires_on: string } | null;
  document_request_items: { id: string; label: string; position: number; status: string; note: string | null }[];
}

export async function sendDocumentReminders(ctx: { db: Db; http: Http; apiKey?: string; now?: Date }, site: string): Promise<{ sent: number; failed: number }> {
  const { db, now = new Date() } = ctx, today = brusselsDay(now), count = { sent: 0, failed: 0 };
  const rows = await fetchAll<Row>((from, to) => db.from("document_requests")
    .select("id, client_id, created_by, deadline_id, due_date, language, reminders, status, sent_at, last_contact_on, mails_sent, reminder_error, clients(status, email, created_by), document_request_links(token, expires_on), document_request_items(id, label, position, status, note)")
    .eq("status", "open").order("id").range(from, to));
  for (const r of rows) {
    const missing = r.document_request_items.filter((i) => i.status === "missing").sort((a, b) => a.position - b.position);
    const next = followUp(r, missing.length > 0, today);
    if (next?.kind !== "reminder" || r.clients.status !== "active") continue;
    // One request that fails must not stop the others.
    const error = await remind(ctx, r, missing, next.day, today, site).catch((e) => (e as Error).message || "Erreur inconnue");
    count[error ? "failed" : "sent"]++;
    if (error !== r.reminder_error) {
      const saved = await db.from("document_requests").update({ reminder_error: error?.slice(0, 500) ?? null }).eq("id", r.id);
      if (saved.error) console.error("reminder_error not saved", r.id, saved.error.message);
    }
  }
  return count;
}

/** The reason when nothing was sent. */
async function remind(ctx: { db: Db; http: Http; apiKey?: string; now?: Date }, r: Row, missing: Row["document_request_items"], day: string, today: string, site: string): Promise<string | null> {
  const link = r.document_request_links;
  if (!link || link.expires_on < today) return "Le lien a expiré : renouvelez-le";
  // Asking again with the same key repeats a failed reminder instead of adding one.
  const requestId = await stableId(`${r.id}:${day}:${missing.map((i) => i.id).sort().join()}`);
  const { data: mails, error } = await ctx.db.from("client_correspondence").select("status, recipient_email, request_id").eq("document_request_id", r.id);
  if (error) throw error;
  const known = mails as { status: string; recipient_email: string | null; request_id: string | null }[];
  if (known.some((m) => m.status === "sending" && m.request_id !== requestId)) return "Le résultat d'un e-mail précédent est inconnu : vérifiez l'historique du client";
  if (known.some((m) => ["bounced", "complained"].includes(m.status) && m.recipient_email === r.clients.email?.trim())) return "Un e-mail précédent a été refusé par cette adresse";
  const firm = await firmFor(ctx.db, await firmScope(ctx.db, r.created_by), r.created_by, r.clients.created_by);
  const text = reminderMail({ lang: asLang(r.language), firm, due: r.due_date, url: uploadLink(site, link.token), items: missing });
  const reply = await sendClientMail(ctx, r.created_by, { requestId, clientId: r.client_id, deadlineId: r.deadline_id, documentRequestId: r.id, ...text });
  return reply.code === 200 && ["sent", "delivered"].includes(reply.status ?? "") ? null : reply.error || "Résultat inconnu";
}
