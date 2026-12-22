// Amounts of a time line. The stored quantity has four decimals and the total is computed from it,
// because Odoo and Peppol multiply that quantity themselves (same rule as prepare_monthly_invoice).
const round = (n: number, digits: number) => Number(Math.round(Number(`${n.toFixed(8)}e${digits}`)) + `e-${digits}`);

export const roundCents = (n: number) => round(n, 2);

export function timeAmounts(minutes: number, hourlyRate: number): { quantity: number; unit_price: number; line_total: number } {
  const quantity = round((minutes || 0) / 60, 4);
  return { quantity, unit_price: hourlyRate, line_total: roundCents(quantity * hourlyRate) };
}

/** A missing rate is not a zero rate: hours without one stay unbilled until it is filled in. */
export function hasHourlyRate(entry: { hourly_rate?: number | string | null }): boolean {
  return entry.hourly_rate !== null && entry.hourly_rate !== undefined;
}
