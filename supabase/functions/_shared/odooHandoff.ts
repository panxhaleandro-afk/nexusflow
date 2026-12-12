export function odooManagesInvoice(enabled: boolean, invoice: { odoo_move_id?: number | null }) {
  return enabled || !!invoice.odoo_move_id;
}

export function monthlyOdooTransferEnabled(settings: { enabled?: boolean; monthly_auto_transfer?: boolean; last_test_ok?: boolean } | null) {
  return settings?.enabled === true && settings.monthly_auto_transfer === true && settings.last_test_ok === true;
}