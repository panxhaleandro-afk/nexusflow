// Time-entry approval workflow: draft -> submitted -> approved.
// Only approved, billable, not-yet-invoiced entries linked to a client can be invoiced.
export type ApprovalStatus = "draft" | "submitted" | "approved";

export function isInvoiceableTimeEntry(e: { billable?: boolean; invoiced?: boolean; client_id?: string | null; approval_status?: string | null }): boolean {
  return !!e.billable && !e.invoiced && !!e.client_id && e.approval_status === "approved";
}

export function nextApprovalStatus(current: ApprovalStatus, action: "submit" | "approve" | "reject", canApprove: boolean): ApprovalStatus {
  if (action === "submit") return current === "draft" ? "submitted" : current;
  if (action === "reject") return canApprove && current !== "draft" ? "draft" : current;
  if (!canApprove) return current;
  return current === "submitted" || current === "draft" ? "approved" : current;
}

export const APPROVAL_LABELS: Record<ApprovalStatus, string> = { draft: "Brouillon", submitted: "Soumis", approved: "Validé" };
