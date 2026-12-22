import { followUp, type FollowUpRequest } from "../../supabase/functions/_shared/documentRequests";

export const ITEM_STATUS = {
  missing: { label: "Attendu", className: "text-muted-foreground" },
  received: { label: "Reçu, à vérifier", className: "border-amber-500 text-foreground" },
  not_available: { label: "Le client ne l'a pas", className: "border-amber-500 text-foreground" },
  accepted: { label: "Accepté", className: "border-emerald-200 text-emerald-700" },
} as const;
export type ItemStatus = keyof typeof ITEM_STATUS;

export interface RequestState extends FollowUpRequest { reminder_error: string | null; document_request_items: { status: string }[] }
export type Todo = "check" | "send" | "call" | "remind";
export const TODO_LABELS: Record<Todo, string> = { check: "Documents à vérifier", send: "Demande à envoyer", call: "Appeler le client", remind: "Rappel à envoyer" };

/** What the user has to do for a request, the most useful step first. Null while the client has the ball. */
export function requestTodo(r: RequestState, today: string, sentByApp: boolean): Todo | null {
  if (r.status !== "open") return null;
  if (r.document_request_items.some((i) => i.status === "received" || i.status === "not_available")) return "check";
  if (!r.sent_at) return "send";
  const next = followUp(r, r.document_request_items.some((i) => i.status === "missing"), today);
  if (next?.kind === "call") return "call";
  // The daily job sends it, unless the firm has no sending domain or the last attempt failed.
  return next && (!sentByApp || r.reminder_error) ? "remind" : null;
}
