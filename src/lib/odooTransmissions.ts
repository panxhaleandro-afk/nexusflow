export type OdooTransmission = {
  id: string;
  action: string;
  ok: boolean;
  message: string | null;
  created_at: string;
  invoice_id: string | null;
  invoices?: {
    invoice_number: string;
    odoo_name: string | null;
    clients?: { company_name: string } | null;
  } | Array<{
    invoice_number: string;
    odoo_name: string | null;
    clients?: { company_name: string } | null;
  }> | null;
};

const ALERT_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

// Only Odoo's confirmed send events alert the firm; drafts and failed transfers do not.
export function recentOdooSendAlerts<T extends Pick<OdooTransmission, "action" | "ok" | "created_at">>(
  transmissions: readonly T[],
  now = new Date(),
): T[] {
  const nowMs = now.getTime();
  return transmissions
    .filter((transmission) => {
      const sentMs = new Date(transmission.created_at).getTime();
      return transmission.action === "sent"
        && transmission.ok
        && Number.isFinite(sentMs)
        && sentMs <= nowMs
        && sentMs >= nowMs - ALERT_WINDOW_MS;
    })
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export function transmissionInvoice(transmission: OdooTransmission) {
  return Array.isArray(transmission.invoices) ? transmission.invoices[0] : transmission.invoices;
}
