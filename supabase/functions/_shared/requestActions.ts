// What users do with document requests. Service-role code: every reference is checked here.
import { firmFor } from "./clientMail.ts";
import { canHandleRequest } from "./clientUpload.ts";
import { asLang, linkExpiry, newToken, uploadLink } from "./documentRequests.ts";
import { firmScope } from "./firmAccess.ts";

// deno-lint-ignore no-explicit-any
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = any;
export type RequestAction =
  | { action: "create"; id: string; clientId: string; deadlineId?: string | null; dueDate: string; language: string; reminders: boolean; labels: string[] }
  | { action: "firm"; clientId: string }
  | { action: "link" | "renew" | "cancel" | "called"; id: string }
  | { action: "update"; id: string; dueDate?: string; reminders?: boolean }
  | { action: "review"; itemId: string; accept: boolean; note?: string | null };
export interface ActionReply { code: number; error?: string; url?: string; firm?: string; result?: string }
const refuse = (code: number, error: string): ActionReply => ({ code, error });
const NOT_FOUND = refuse(404, "Demande introuvable"), FINISHED = refuse(409, "Cette demande est déjà terminée ou annulée");

export async function requestAction(db: Db, userId: string, a: RequestAction, site: string, today: string): Promise<ActionReply> {
  const scope = await firmScope(db, userId);
  // deno-lint-ignore no-explicit-any
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const done = (r: { error: any }) => { if (r.error) throw r.error; };

  if (a.action === "create" || a.action === "firm") {
    const { data: client } = await db.from("clients").select("id, created_by").eq("id", a.clientId).maybeSingle();
    if (!client || !scope.peers.has(client.created_by)) return refuse(404, "Client introuvable");
    // Colleagues cannot read the profile of the firm themselves, but sign with its name.
    if (a.action === "firm") return { code: 200, firm: await firmFor(db, scope, userId, client.created_by) };
    if (a.deadlineId) {
      const { data: d } = await db.from("deadlines").select("client_id, created_by, assigned_to").eq("id", a.deadlineId).maybeSingle();
      if (!d || d.client_id !== a.clientId || !(scope.managed.has(d.created_by) || (scope.peers.has(d.created_by) && d.assigned_to === userId))) return refuse(404, "Échéance introuvable pour ce client");
    }
    const { error } = await db.rpc("create_document_request", {
      _id: a.id, _user: userId, _client: a.clientId, _deadline: a.deadlineId ?? null, _due: a.dueDate, _language: asLang(a.language), _reminders: a.reminders,
      _labels: a.labels, _token: newToken(), _expires: linkExpiry(a.dueDate, today),
    });
    // The same id again is a repeated click: hand out the link of the request that exists.
    if (error && error.code !== "23505") throw error;
  }

  const itemId = a.action === "review" ? a.itemId : null;
  let id = a.action === "review" ? null : a.id;
  if (itemId) id = (await db.from("document_request_items").select("request_id").eq("id", itemId).maybeSingle()).data?.request_id ?? null;
  if (!id) return NOT_FOUND;
  const { data: r, error } = await db.from("document_requests").select("id, created_by, due_date, status, clients(created_by), deadlines(assigned_to, created_by), document_request_links(token, expires_on)").eq("id", id).maybeSingle();
  if (error) throw error;
  if (!r || !canHandleRequest(scope, userId, r)) return NOT_FOUND;
  if (r.status !== "open") return FINISHED;

  switch (a.action) {
    case "review": {
      const { data, error } = await db.rpc("review_request_item", { _item: itemId, _accept: a.accept, _note: a.note?.trim() || null });
      if (error) throw error;
      return data === "closed" ? FINISHED : { code: 200, result: data };
    }
    case "cancel": done(await db.from("document_requests").update({ status: "cancelled", reminder_error: null }).eq("id", id).eq("status", "open")); return { code: 200 };
    case "called": done(await db.from("document_requests").update({ last_contact_on: today }).eq("id", id)); return { code: 200 };
    case "update":
      if (a.dueDate === undefined && a.reminders === undefined) return refuse(400, "Rien à modifier");
      done(await db.from("document_requests").update({ ...(a.dueDate && { due_date: a.dueDate }), ...(a.reminders !== undefined && { reminders: a.reminders }) }).eq("id", id));
      if (a.dueDate) done(await db.from("document_request_links").update({ expires_on: linkExpiry(a.dueDate, today) }).eq("request_id", id));
      return { code: 200 };
    default: {
      let link = r.document_request_links;
      if (a.action === "renew") {
        link = { token: newToken(), expires_on: linkExpiry(r.due_date, today) };
        done(await db.from("document_request_links").update(link).eq("request_id", id));
      }
      if (link.expires_on < today) return refuse(409, "Le lien a expiré. Renouvelez-le d'abord.");
      return { code: 200, url: uploadLink(site, link.token), firm: await firmFor(db, scope, r.created_by, r.clients.created_by) };
    }
  }
}
