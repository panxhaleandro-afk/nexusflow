type InvoiceReminderSource = {
  status: string;
  issue_date: string;
  odoo_state?: string | null;
  odoo_sent_at?: string | null;
};

// No month cutoff: an unsent draft remains actionable until its state changes.
export function pendingDraftInvoices<T extends InvoiceReminderSource>(invoices: readonly T[]): T[] {
  return invoices.filter((invoice) => invoice.status === "draft"
    && !invoice.odoo_sent_at
    && invoice.odoo_state !== "posted"
    && invoice.odoo_state !== "cancel")
    .sort((a, b) => a.issue_date.localeCompare(b.issue_date));
}