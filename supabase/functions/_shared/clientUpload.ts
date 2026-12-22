// What a client can do with an upload link: see the list, add files, or say a document does not exist. Never read a file.
import { firmFor } from "./clientMail.ts";
import { asLang, type Lang } from "./documentRequests.ts";
import { type FirmScope, firmScope } from "./firmAccess.ts";
import { userStoragePath } from "./storagePath.ts";
import { checkUpload, MAX_UPLOAD } from "./uploadType.ts";

// deno-lint-ignore no-explicit-any
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = any;
interface Item { id: string; label: string; position: number; status: string; note: string | null; documents: { id: string }[] }
interface OpenRequest { id: string; client_id: string; created_by: string; language: string; due_date: string; status: string; clients: { created_by: string }; document_request_items: Item[] }

export type ClientView = { state: "closed" | "complete"; language: Lang } | {
  state: "open"; firm: string; language: Lang; dueDate: string;
  items: { id: string; label: string; status: string; note: string | null; files: number }[];
};
export interface Reply { code: number; error?: string }
export const CLOSED: Reply = { code: 410, error: "closed" };
const UNKNOWN: Reply = { code: 404, error: "unknown" };

/** Null for a key that does not exist. */
async function findRequest(db: Db, token: string, today: string): Promise<{ request: OpenRequest; state: "open" | "closed" | "complete" } | null> {
  const { data, error } = await db.from("document_request_links")
    .select("expires_on, document_requests(id, client_id, created_by, language, due_date, status, clients(created_by), document_request_items(id, label, position, status, note, documents(id)))")
    .eq("token", token).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const request = data.document_requests as OpenRequest;
  return { request, state: request.status === "complete" ? "complete" : request.status !== "open" || data.expires_on < today ? "closed" : "open" };
}

export async function viewRequest(db: Db, token: string, today: string): Promise<ClientView | null> {
  const found = await findRequest(db, token, today);
  if (!found) return null;
  const { request: r, state } = found, language = asLang(r.language);
  if (state !== "open") return { state, language };
  return {
    state, language, dueDate: r.due_date, firm: await firmFor(db, await firmScope(db, r.created_by), r.created_by, r.clients.created_by),
    items: [...r.document_request_items].sort((a, b) => a.position - b.position).map((i) => ({ id: i.id, label: i.label, status: i.status, note: i.note, files: i.documents.length })),
  };
}

export async function receiveFile(db: Db, file: { token: string; itemId: string; name: string; content: Uint8Array }, today: string): Promise<Reply> {
  if (file.content.length > MAX_UPLOAD) return { code: 413, error: "size" };
  const found = await findRequest(db, file.token, today);
  if (!found) return UNKNOWN;
  const r = found.request;
  if (found.state !== "open") return CLOSED;
  if (!r.document_request_items.some((i) => i.id === file.itemId)) return UNKNOWN;
  const checked = checkUpload(file.name.slice(-200), file.content);
  if (!checked) return { code: 415, error: "type" };

  const path = userStoragePath(r.created_by, r.client_id, "requests", r.id, `${crypto.randomUUID()}_${checked.name}`);
  const bucket = db.storage.from("client-documents");
  const stored = await bucket.upload(path, file.content, { contentType: checked.type, upsert: false });
  if (stored.error) throw stored.error;
  // Checks the link and the number of files again under a lock, so two uploads at once cannot pass the limit.
  const { data, error } = await db.rpc("register_client_upload", { _token: file.token, _item: file.itemId, _path: path, _name: checked.name });
  if (!error && data === "ok") return { code: 200 };
  const removed = await bucket.remove([path]);
  if (removed.error) console.error("Unregistered upload left behind:", r.id, removed.error.message);
  if (error) throw error;
  return data === "closed" ? CLOSED : { code: 409, error: String(data) };
}

/** The same people as the read policy on document_requests. */
export function canHandleRequest(scope: FirmScope, userId: string, r: { created_by: string; deadlines: { assigned_to: string | null; created_by: string } | null }): boolean {
  return scope.managed.has(r.created_by) || (scope.peers.has(r.created_by) && !!r.deadlines && [r.deadlines.assigned_to, r.deadlines.created_by].includes(userId));
}
