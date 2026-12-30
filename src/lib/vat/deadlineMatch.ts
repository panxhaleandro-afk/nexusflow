import { vatPeriodFromDeadline } from "@/lib/intervat/period";

export interface VatDeadline { id: string; title: string; client_id: string | null; category: string | null; status: string; due_date: string }
export interface VatDocument { clientId: string; kind: "vat" | "va"; year: number; month: number | null; quarter: number | null }

export const VAT_CATEGORY = { vat: "vat_return", va: "advance_payment" } as const;

/** Quarter and year of an advance payment, which is due within the year it is for: "Advance Payment VA4 – 2026". */
function advancePeriod({ title, due_date }: VatDeadline) {
  const quarter = Number(title.match(/\b(?:VA|Q|T)\s?([1-4])\b/i)?.[1] ?? 0);
  return { quarter, year: Number(title.match(/\b20\d{2}\b/)?.[0] ?? due_date.slice(0, 4)) };
}

/** The client's open deadline for exactly this period, or null: sending completes it, so it is never guessed. */
export function matchVatDeadline(deadlines: VatDeadline[], { clientId, kind, year, month, quarter }: VatDocument): string | null {
  const samePeriod = (d: VatDeadline) => {
    if (kind === "va") {
      const p = advancePeriod(d);
      return p.quarter === quarter && p.year === year;
    }
    const p = vatPeriodFromDeadline(d);
    return !!p && p.year === year && p.periodNumber === (p.frequency === "monthly" ? month : quarter);
  };
  return deadlines
    .filter((d) => d.client_id === clientId && d.category === VAT_CATEGORY[kind] && d.status !== "completed" && d.status !== "filed" && samePeriod(d))
    .sort((a, b) => a.due_date.localeCompare(b.due_date))[0]?.id ?? null;
}
