// Profitability, WIP and realisation rules (pure; covered by Vitest).

export interface CostRate { collaborator_user_id: string | null; hourly_cost: number; valid_from: string; valid_to: string | null }
export interface Entry { client_id: string | null; created_by: string; date: string; duration_minutes: number; hourly_rate: number | null; billable: boolean; invoiced: boolean }

/** Hourly cost on a date: the collaborator's own dated rate, else the firm-wide rate (no collaborator). */
export function costRateAt(rates: CostRate[], userId: string, date: string): number {
  const valid = rates.filter((r) => r.valid_from <= date && (!r.valid_to || r.valid_to >= date));
  const pick = (list: CostRate[]) => list.sort((a, b) => b.valid_from.localeCompare(a.valid_from))[0];
  const own = pick(valid.filter((r) => r.collaborator_user_id === userId));
  const firm = pick(valid.filter((r) => !r.collaborator_user_id));
  return Number((own ?? firm)?.hourly_cost ?? 0);
}

export interface ClientProfit {
  clientId: string; hours: number; value: number; invoicedValue: number; wip: number; cost: number; margin: number; realisation: number | null;
}

const r2 = (n: number) => Math.round(n * 100) / 100;

export function clientProfitability(entries: Entry[], rates: CostRate[]): ClientProfit[] {
  const map = new Map<string, ClientProfit>();
  for (const e of entries) {
    if (!e.client_id) continue;
    const h = (e.duration_minutes || 0) / 60;
    const value = e.billable ? h * (e.hourly_rate || 0) : 0;
    const c = map.get(e.client_id) ?? { clientId: e.client_id, hours: 0, value: 0, invoicedValue: 0, wip: 0, cost: 0, margin: 0, realisation: null };
    c.hours += h;
    c.value += value;
    if (e.invoiced) c.invoicedValue += value; else c.wip += value;
    c.cost += h * costRateAt(rates, e.created_by, e.date);
    map.set(e.client_id, c);
  }
  return [...map.values()].map((c) => ({
    ...c,
    hours: r2(c.hours), value: r2(c.value), invoicedValue: r2(c.invoicedValue), wip: r2(c.wip), cost: r2(c.cost),
    // Margin on invoiced work: what was billed minus the cost of all hours spent.
    margin: r2(c.invoicedValue - c.cost),
    realisation: c.value > 0 ? r2((c.invoicedValue / c.value) * 100) : null,
  }));
}

/** Flat-fee overrun: time value spent in the period reaches the threshold share of the fee. */
export function flatFeeUsage(timeValue: number, feeAmount: number, threshold = 0.8): { ratio: number; alert: boolean } {
  if (!feeAmount || feeAmount <= 0) return { ratio: 0, alert: false };
  const ratio = timeValue / feeAmount;
  return { ratio: r2(ratio * 100) / 100, alert: ratio >= threshold };
}
