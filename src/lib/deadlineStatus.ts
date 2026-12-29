import type { Database } from "@/integrations/supabase/types";

/** Simplified deadline workflow: 5 steps. DB enum values are reused. */
export const WORKFLOW = ["pending", "in_progress", "documents_received", "completed", "filed"] as const;
export type WorkflowStatus = (typeof WORKFLOW)[number];

export const STATUS_META: Record<WorkflowStatus, { label: string; className: string; dot: string }> = {
  pending: { label: "Pas commencé", className: "bg-workflow-pending text-workflow-pending-foreground border-border", dot: "bg-workflow-pending border border-muted-foreground" },
  in_progress: { label: "En cours", className: "bg-workflow-progress/10 text-foreground border-workflow-progress/50", dot: "bg-workflow-progress" },
  documents_received: { label: "Documents reçus", className: "bg-workflow-received/10 text-foreground border-workflow-received/50", dot: "bg-workflow-received" },
  completed: { label: "Fait", className: "bg-workflow-completed/10 text-foreground border-workflow-completed/50", dot: "bg-workflow-completed" },
  filed: { label: "Envoyé au client", className: "bg-workflow-filed text-workflow-filed-foreground border-workflow-filed", dot: "bg-workflow-filed" },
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

/** The columns to save for a new status. */
export const statusChange = (completedAt: string | null, status: WorkflowStatus) =>
  ({ status, completed_at: isDone(status) ? completedAt ?? new Date().toISOString() : null });

export const CATEGORY_LABELS: Record<Database["public"]["Enums"]["deadline_category"], string> = {
  vat_return: "Déclaration TVA",
  income_tax: "Impôt des personnes physiques",
  corporate_tax: "Impôt des sociétés",
  annual_accounts: "Comptes annuels",
  payroll: "Paie",
  social_contributions: "Cotisations sociales",
  advance_payment: "Versement anticipé",
  other: "Autre",
};

export const PRIORITY_LABELS: Record<Database["public"]["Enums"]["deadline_priority"], string> = {
  low: "Basse", medium: "Moyenne", high: "Haute", urgent: "Urgente",
};

export const INTERVAL_LABELS: Record<string, string> = { monthly: "Chaque mois", quarterly: "Chaque trimestre", yearly: "Chaque année" };

export const TASK_STATUS_LABELS: Record<Database["public"]["Enums"]["task_status"], string> = {
  todo: "À faire", in_progress: "En cours", blocked: "Bloqué", done: "Terminé",
};

export const MANDATE_LABELS: Record<Database["public"]["Enums"]["mandate_type"], string> = {
  vat_returns: "Déclarations TVA",
  income_tax: "Impôt des personnes physiques",
  corporate_tax: "Impôt des sociétés",
  annual_accounts: "Comptes annuels",
  payroll: "Paie",
  bookkeeping: "Comptabilité",
  advisory: "Conseil",
  other: "Autre",
};
