// Dates of the Belgian obligations and rules for repeating deadlines. Shared by the app, the daily job and Vitest.
// Dates are plain "YYYY-MM-DD" strings, calculated in UTC so no time zone can shift them.

/** Legal due dates in one place: confirmed in December 2026, check them again every year. Months are 1–12. */
export const LEGAL_DATES = {
  vatMonthlyDay: 20, // of the month after the period
  vatQuarterlyDay: 25, // of the month after the quarter
  personalTax: { month: 6, day: 30 },
  personalTaxByAccountant: { month: 10, day: 15 },
  corporateTax: { month: 9, day: 30 }, // financial year ending on 31 December
  advancePayments: [{ month: 4, day: 10 }, { month: 7, day: 10 }, { month: 10, day: 10 }, { month: 12, day: 20 }],
};

const LOOKAHEAD_DAYS = 60;
const EN = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const FR = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const NL = ["januari", "februari", "maart", "april", "mei", "juni", "juli", "augustus", "september", "oktober", "november", "december"];
const QUARTERS = ["Jan–Mar", "Apr–Jun", "Jul–Sep", "Oct–Dec"];
const capital = (s: string) => s[0].toUpperCase() + s.slice(1);

const iso = (d: Date) => d.toISOString().slice(0, 10);
export const addDays = (date: string, days: number) => iso(new Date(Date.parse(date) + days * 86_400_000));

/** `month` counts from 0 and may pass 11. A weekend moves to Monday; a short month ends on its last day. */
export function dueOn(year: number, month: number, day: number): string {
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const date = new Date(Date.UTC(year, month, Math.min(day, lastDay)));
  const weekday = date.getUTCDay();
  return addDays(iso(date), weekday === 6 ? 2 : weekday === 0 ? 1 : 0);
}

type Category = "vat_return" | "income_tax" | "corporate_tax" | "advance_payment";
export interface NewDeadline {
  client_id: string;
  occurrence_key: string;
  title: string;
  description: string;
  due_date: string;
  category: Category;
  priority: "medium" | "high";
  recurring: true;
  recurrence_interval: "monthly" | "quarterly" | "yearly";
}

export function belgianDeadlines({ clientId, clientType, vatFrequency, year }: {
  clientId: string; clientType: string | null; vatFrequency: string | null; year: number;
}): NewDeadline[] {
  const rows: NewDeadline[] = [];
  const add = (key: string, title: string, due_date: string, category: Category, priority: NewDeadline["priority"], recurrence_interval: NewDeadline["recurrence_interval"], description: string) =>
    rows.push({ client_id: clientId, occurrence_key: `be:${clientId}:${key}`, title, description, due_date, category, priority, recurring: true, recurrence_interval });

  if (vatFrequency === "monthly") {
    EN.forEach((name, m) => add(`vat:${year}-${String(m + 1).padStart(2, "0")}`, `VAT Return – ${capital(name)} ${year}`, dueOn(year, m + 1, LEGAL_DATES.vatMonthlyDay), "vat_return", "high", "monthly",
      `Monthly Belgian VAT declaration for ${capital(name)} ${year}. Due by the ${LEGAL_DATES.vatMonthlyDay}th of the following month.`));
  } else if (vatFrequency === "quarterly") {
    QUARTERS.forEach((months, q) => add(`vat:${year}-Q${q + 1}`, `VAT Return – Q${q + 1} ${year} (${months})`, dueOn(year, q * 3 + 3, LEGAL_DATES.vatQuarterlyDay), "vat_return", "high", "quarterly",
      `Quarterly Belgian VAT declaration for Q${q + 1} ${year} (${months}). Due by the ${LEGAL_DATES.vatQuarterlyDay}th of the month following the quarter.`));
  }

  if (clientType === "physical_person") {
    const own = LEGAL_DATES.personalTax, mandate = LEGAL_DATES.personalTaxByAccountant;
    add(`ipp:${year}`, `Personal Income Tax (IPP) – Assessment year ${year} (income ${year - 1})`, dueOn(year, own.month - 1, own.day), "income_tax", "high", "yearly",
      `Belgian personal income tax filing (IPP/PB) in ${year}, on the income of ${year - 1}. Own filing via Tax-on-Web.`);
    add(`ipp-mandate:${year}`, `IPP via Accountant – Assessment year ${year} (income ${year - 1})`, dueOn(year, mandate.month - 1, mandate.day), "income_tax", "medium", "yearly",
      `Belgian personal income tax filing in ${year} by an accountant or mandatary, on the income of ${year - 1}.`);
  } else {
    const tax = LEGAL_DATES.corporateTax;
    add(`isoc:${year}`, `Corporate Tax (ISOC) – FY ${year - 1}`, dueOn(year, tax.month - 1, tax.day), "corporate_tax", "high", "yearly",
      `Belgian corporate tax filing (ISOC/VenB) for the financial year ending on 31 December ${year - 1}.`);
    LEGAL_DATES.advancePayments.forEach(({ month, day }, i) => add(`va${i + 1}:${year}`, `Advance Payment VA${i + 1} – ${year}`, dueOn(year, month - 1, day), "advance_payment", "medium", "quarterly",
      `Belgian advance corporate tax payment (voorafbetaling) VA${i + 1} for ${year}.`));
  }
  return rows;
}

/** The key of a deadline made by `belgianDeadlines`, read from its title: older rows were saved without one. */
export function belgianKey(clientId: string | null, title: string): string | null {
  if (!clientId) return null;
  const key = (part: string) => `be:${clientId}:${part}`;
  let m = title.match(/^VAT Return – ([A-Z][a-z]+) (20\d{2})$/);
  if (m && EN.includes(m[1].toLowerCase())) return key(`vat:${m[2]}-${String(EN.indexOf(m[1].toLowerCase()) + 1).padStart(2, "0")}`);
  if ((m = title.match(/^VAT Return – (Q[1-4]) (20\d{2})\b/))) return key(`vat:${m[2]}-${m[1]}`);
  if ((m = title.match(/^(Personal Income Tax \(IPP\)|IPP via Accountant) – Assessment year (20\d{2})\b/))) return key(`${m[1].startsWith("IPP") ? "ipp-mandate" : "ipp"}:${m[2]}`);
  // Titles used until December 2026 name the income year.
  if ((m = title.match(/^Personal Income Tax \(IPP\) – Tax year (20\d{2})$/))) return key(`ipp:${Number(m[1]) + 1}`);
  if ((m = title.match(/^IPP via Accountant – Tax year (20\d{2})$/))) return key(`ipp-mandate:${Number(m[1]) + 1}`);
  if ((m = title.match(/^Corporate Tax \(ISOC\) – FY (20\d{2})$/))) return key(`isoc:${Number(m[1]) + 1}`);
  if ((m = title.match(/^Advance Payment VA([1-4]) – (20\d{2})$/))) return key(`va${m[1]}:${m[2]}`);
  return null;
}

type Existing = { title: string; occurrence_key: string | null };
const keyOf = (clientId: string | null, d: Existing) => d.occurrence_key?.startsWith("be:") ? d.occurrence_key : belgianKey(clientId, d.title);

export const isBelgian = (d: Existing & { client_id: string | null }) => keyOf(d.client_id, d)?.startsWith("be:") ?? false;

/** The rows a client does not have yet. */
export function withoutExisting(rows: NewDeadline[], existing: (Existing & { client_id: string | null })[]): NewDeadline[] {
  const known = new Set(existing.map((d) => keyOf(d.client_id, d)));
  return rows.filter((r) => !known.has(r.occurrence_key));
}

/** From December on: the obligations of this year again for next year, unless next year was already started. */
export function nextYearDeadlines(client: { id: string; client_type: string | null; vat_frequency: string | null }, existing: Existing[], today: string): NewDeadline[] {
  const target = Number(addDays(today, 31).slice(0, 4));
  const parts = existing.map((d) => keyOf(client.id, d)?.split(":")).filter((p): p is string[] => !!p).map(([, , kind, period]) => ({ kind, period, year: Number(period.slice(0, 4)) }));
  if (parts.some((p) => p.year >= target)) return [];
  const kinds = new Set(parts.filter((p) => p.year === target - 1).map((p) => p.kind));
  // Without a VAT frequency in the client file, keep the rhythm of this year's returns.
  const vat = parts.find((p) => p.kind === "vat" && p.year === target - 1);
  const vatFrequency = client.vat_frequency ?? (vat && (vat.period.includes("Q") ? "quarterly" : "monthly")) ?? null;
  return belgianDeadlines({ clientId: client.id, clientType: client.client_type, vatFrequency, year: target })
    .filter((r) => kinds.has(r.occurrence_key.split(":")[2]) && r.due_date >= today);
}

/** Moves a month, quarter or year named in a title by the given number of months. */
export function nextTitle(title: string, months: number): string {
  let years: number | null = null;
  const shift = (index: number, steps: number, size: number) => {
    years ??= Math.floor((index + steps) / size);
    return (index + steps) % size;
  };
  let result = title;
  if (months % 3 === 0) result = result.replace(/\b([QT])([1-4])\b/g, (_, letter, n) => letter + (shift(Number(n) - 1, months / 3, 4) + 1));
  result = result.replace(/\p{L}+/gu, (word) => {
    const lower = word.toLowerCase();
    const isCapital = word[0] !== lower[0];
    const names = (isCapital ? [FR, EN, NL] : [FR, NL, EN]).find((list) => list.includes(lower));
    if (!names) return word;
    const next = names[shift(names.indexOf(lower), months, 12)];
    return isCapital ? capital(next) : next;
  });
  const add = years ?? (months % 12 === 0 ? months / 12 : 0);
  return add ? result.replace(/\b20\d{2}\b/g, (y) => String(Number(y) + add)) : result;
}

export interface RecurringDeadline {
  id: string;
  title: string;
  due_date: string;
  category: string;
  recurrence_interval: string | null;
  occurrence_key: string | null;
  recurrence_day: number | null;
}
const STEP: Record<string, number> = { monthly: 1, quarterly: 3, yearly: 12 };

/** The next occurrence of a deadline the user made repeating, once it is less than 60 days away. */
export function nextOccurrence(d: RecurringDeadline, today: string) {
  // Each quarterly advance payment is a separate deadline with its own date, so it comes back once a year.
  const step = d.category === "advance_payment" ? 12 : STEP[d.recurrence_interval ?? ""];
  if (!step) return null;
  // The key keeps the intended month: a weekend can push the due date into the next one.
  const [root, period] = d.occurrence_key?.split(":") ?? [d.id, d.due_date.slice(0, 7)];
  const [year, month] = period.split("-").map(Number);
  const day = d.recurrence_day ?? Number(d.due_date.slice(8));
  for (let months = step; ; months += step) {
    const due_date = dueOn(year, month - 1 + months, day);
    if (due_date > addDays(today, LOOKAHEAD_DAYS)) return null;
    if (due_date < today) continue;
    const intended = iso(new Date(Date.UTC(year, month - 1 + months, 1))).slice(0, 7);
    return { title: nextTitle(d.title, months), due_date, occurrence_key: `${root}:${intended}`, recurrence_day: day };
  }
}
