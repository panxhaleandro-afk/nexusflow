export function odooManagesInvoice(enabled: boolean, invoice: { odoo_move_id?: number | null }) {
  return enabled || !!invoice.odoo_move_id;
}

// Odoo owns the status of invoices it holds, and issues the drafts of a delegating firm.
// Invoices already issued in NexusFlow and never linked stay editable, so they can be marked paid.
export function odooLocksInvoiceStatus(enabled: boolean, invoice: { odoo_move_id?: number | null; status?: string | null }) {
  return !!invoice.odoo_move_id || (enabled && invoice.status === "draft");
}

export function monthlyOdooTransferEnabled(settings: { enabled?: boolean; monthly_auto_transfer?: boolean; last_test_ok?: boolean } | null) {
  return settings?.enabled === true && settings.monthly_auto_transfer === true && settings.last_test_ok === true;
}

// `posted` means validated, not necessarily sent. Odoo sets is_move_sent only
// after its Send & Print flow, so it is the event surfaced to the firm.
export function newOdooSendEvents(
  invoices: readonly { id: string; odoo_move_id: number }[],
  moves: readonly { id: number; name?: string | null; is_move_sent?: boolean | null }[],
  alreadyRecorded: ReadonlySet<string>,
) {
  const movesById = new Map(moves.map((move) => [move.id, move]));
  return invoices.flatMap((invoice) => {
    const move = movesById.get(invoice.odoo_move_id);
    if (move?.is_move_sent !== true || alreadyRecorded.has(invoice.id)) return [];
    return [{ invoiceId: invoice.id, odooName: move.name || null }];
  });
}
