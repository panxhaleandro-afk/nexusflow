// Pure rules for contractual flat fees (forfaits). Shared by the monthly run and tests.
export interface FlatFee {
  frequency: "monthly" | "quarterly" | "yearly" | string;
  start_date: string; // YYYY-MM-DD
  end_date?: string | null;
  active: boolean;
  last_billed_period?: string | null; // YYYY-MM
}

/** Is this fee due for the billing period "YYYY-MM" (billed at the end of each period)? */
export function isFlatFeeDue(fee: FlatFee, period: string): boolean {
  if (!fee.active) return false;
  const [y, m] = period.split("-").map(Number);
  const periodStart = `${period}-01`;
  const periodEnd = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
  if (fee.start_date > periodEnd) return false;
  if (fee.end_date && fee.end_date < periodStart) return false;
  if (fee.last_billed_period && fee.last_billed_period >= period) return false;
  const startMonth = Number(fee.start_date.slice(5, 7));
  if (fee.frequency === "quarterly") return m % 3 === 0;
  if (fee.frequency === "yearly") return m === (startMonth === 1 ? 12 : startMonth - 1);
  return true;
}

export const FLAT_FEE_LABELS: Record<string, string> = { monthly: "mensuel", quarterly: "trimestriel", yearly: "annuel" };
