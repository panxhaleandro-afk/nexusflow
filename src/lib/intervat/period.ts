// Reads the VAT period from a deadline title: "VAT Return – January 2026", "TVA Q1 2026", "TVA M03 2026", "T3 2026".
const MONTHS = [
  ["january", "janvier", "januari"], ["february", "fevrier", "februari"], ["march", "mars", "maart"], ["april", "avril"],
  ["may", "mai", "mei"], ["june", "juin", "juni"], ["july", "juillet", "juli"], ["august", "aout", "augustus"],
  ["september", "septembre"], ["october", "octobre", "oktober"], ["november", "novembre"], ["december", "decembre"],
];

export interface VatPeriod { frequency: "monthly" | "quarterly"; year: number; periodNumber: number }

/** Null when the title names no valid period: a return must never be exported for a guessed one. */
export function vatPeriodFromDeadline(deadline: { title?: string | null; due_date?: string | null }): VatPeriod | null {
  const title = (deadline.title ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const quarter = Number(title.match(/\b[qt]([1-4])\b/)?.[1] ?? 0);
  const words = title.split(/[^a-z]+/);
  const month = quarter ? 0 : Number(title.match(/\bm(0[1-9]|1[0-2])\b/)?.[1] ?? 0) || MONTHS.findIndex((names) => names.some((n) => words.includes(n))) + 1;
  if (!quarter && !month) return null;

  let year = Number(title.match(/\b(20\d{2})\b/)?.[1] ?? 0);
  if (!year) {
    // No year in the title: the return is due just after its period.
    const [dueYear, dueMonth] = (deadline.due_date ?? "").split("-").map(Number);
    if (!dueYear || !dueMonth) return null;
    year = (quarter ? quarter * 3 : month) >= dueMonth ? dueYear - 1 : dueYear;
  }
  return quarter ? { frequency: "quarterly", year, periodNumber: quarter } : { frequency: "monthly", year, periodNumber: month };
}
