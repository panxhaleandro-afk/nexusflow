/** Simplified deadline workflow: 5 steps. DB enum values are reused. */
export const WORKFLOW = ["pending", "in_progress", "documents_received", "completed", "filed"] as const;
export type WorkflowStatus = (typeof WORKFLOW)[number];

export const STATUS_META: Record<WorkflowStatus, { label: string; className: string; dot: string }> = {
  pending: { label: "Pas commencé", className: "bg-white text-foreground border-border", dot: "bg-white border border-gray-400" },
  in_progress: { label: "En cours", className: "bg-yellow-100 text-yellow-900 border-yellow-300", dot: "bg-yellow-400" },
  documents_received: { label: "Documents reçus", className: "bg-blue-100 text-blue-900 border-blue-300", dot: "bg-blue-500" },
  completed: { label: "Fait", className: "bg-green-100 text-green-900 border-green-300", dot: "bg-green-500" },
  filed: { label: "Envoyé au client", className: "bg-green-800 text-white border-green-900", dot: "bg-green-800" },
};

/** Maps any legacy status to one of the 5 workflow steps. */
export function normalizeStatus(s: string | null | undefined): WorkflowStatus {
  switch (s) {
    case "in_progress":
    case "documents_requested":
    case "prepared":
    case "under_review":
      return "in_progress";
    case "documents_received":
      return "documents_received";
    case "completed":
      return "completed";
    case "filed":
      return "filed";
    default:
      return "pending";
  }
}

export const isLocked = (s: string | null | undefined) => normalizeStatus(s) === "filed";
export const isDone = (s: string | null | undefined) => ["completed", "filed"].includes(normalizeStatus(s));

export function nextStatus(s: string): WorkflowStatus | null {
  const i = WORKFLOW.indexOf(normalizeStatus(s));
  return i < WORKFLOW.length - 1 ? WORKFLOW[i + 1] : null;
}
export function prevStatus(s: string): WorkflowStatus | null {
  const i = WORKFLOW.indexOf(normalizeStatus(s));
  return i > 0 ? WORKFLOW[i - 1] : null;
}

/** May the user move a deadline from `from` to `to`? A locked one can only be unlocked to "completed". */
export function canTransition(from: string, to: WorkflowStatus): boolean {
  if (isLocked(from)) return to === "completed";
  return true;
}

/** After a document is attached, suggest moving to "documents_received". */
export function statusAfterDocument(s: string): WorkflowStatus | null {
  const n = normalizeStatus(s);
  return n === "pending" || n === "in_progress" ? "documents_received" : null;
}
