import { describe, expect, it } from "vitest";
import { belgianDeadlines, belgianKey, dueOn, nextOccurrence, nextTitle, nextYearDeadlines, withoutExisting, type RecurringDeadline } from "../../supabase/functions/_shared/recurrence";
import { vatPeriodFromDeadline } from "@/lib/intervat/period";

const CLIENT = "c1";
const make = (over: Partial<Parameters<typeof belgianDeadlines>[0]> = {}) =>
  belgianDeadlines({ clientId: CLIENT, clientType: "business", vatFrequency: "monthly", year: 2026, ...over });
const find = (rows: ReturnType<typeof make>, title: string) => rows.find((r) => r.title === title)?.due_date;

describe("dates", () => {
  it("moves a weekend to Monday and shortens to the month's last day", () => {
    expect(dueOn(2026, 5, 20)).toBe("2026-06-22"); // Saturday
    expect(dueOn(2026, 3, 20)).toBe("2026-04-20");
    expect(dueOn(2027, 1, 31)).toBe("2027-03-01"); // 28 February 2027 is a Sunday
    expect(dueOn(2026, 13, 20)).toBe("2027-02-22"); // month 13 = February of the next year
  });
});

describe("Belgian year", () => {
  it("creates the monthly and quarterly VAT returns on the dates used so far", () => {
    const monthly = make();
    expect(monthly.filter((r) => r.category === "vat_return")).toHaveLength(12);
    expect(find(monthly, "VAT Return – January 2026")).toBe("2026-02-20");
    expect(find(monthly, "VAT Return – December 2026")).toBe("2027-01-20");
    const quarterly = make({ vatFrequency: "quarterly" });
    expect(find(quarterly, "VAT Return – Q1 2026 (Jan–Mar)")).toBe("2026-04-27");
    expect(find(quarterly, "VAT Return – Q4 2026 (Oct–Dec)")).toBe("2027-01-25");
  });

  it("names personal tax by assessment year and still knows the older titles", () => {
    const rows = make({ clientType: "physical_person", vatFrequency: null, year: 2027 });
    expect(rows.map((r) => [r.title, r.due_date])).toEqual([
      ["Personal Income Tax (IPP) – Assessment year 2027 (income 2026)", "2027-06-30"],
      ["IPP via Accountant – Assessment year 2027 (income 2026)", "2027-10-15"],
    ]);
    for (const r of rows) expect(belgianKey(CLIENT, r.title)).toBe(r.occurrence_key);
    const old = ["Personal Income Tax (IPP) – Tax year 2026", "IPP via Accountant – Tax year 2026"].map((title) => ({ client_id: CLIENT, title, occurrence_key: null }));
    expect(withoutExisting(rows, old)).toEqual([]);
  });

  it("creates no VAT return when the frequency is unknown", () => {
    expect(make({ vatFrequency: "none" }).some((r) => r.category === "vat_return")).toBe(false);
    expect(make({ vatFrequency: null }).some((r) => r.category === "vat_return")).toBe(false);
  });

  it("gives companies corporate tax and advance payments, and people personal tax", () => {
    expect(make({ vatFrequency: null }).map((r) => r.category)).toEqual(["corporate_tax", "advance_payment", "advance_payment", "advance_payment", "advance_payment"]);
    expect(make({ clientType: "physical_person", vatFrequency: null }).map((r) => r.category)).toEqual(["income_tax", "income_tax"]);
  });

  it("keeps titles from which the VAT period can be read, and recognises its own titles", () => {
    for (const row of [...make(), ...make({ vatFrequency: "quarterly" }), ...make({ clientType: "physical_person" })]) {
      if (row.category === "vat_return") expect(vatPeriodFromDeadline(row)?.year).toBe(2026);
      expect(belgianKey(CLIENT, row.title)).toBe(row.occurrence_key);
    }
    expect(belgianKey(CLIENT, "Annual Client Listing")).toBeNull();
    expect(belgianKey(null, "VAT Return – January 2026")).toBeNull();
  });

  it("gives every deadline of a client its own key", () => {
    const keys = [...make(), ...make({ year: 2027 })].map((r) => r.occurrence_key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys[0]).not.toBe(make({ clientId: "c2" })[0].occurrence_key);
  });
});

describe("next year", () => {
  const client = { id: CLIENT, client_type: "business", vat_frequency: "quarterly" };
  const year = make({ vatFrequency: "quarterly" });
  const titles = (rows: { title: string }[]) => rows.map((r) => r.title);

  it("waits until December, then prepares the same obligations", () => {
    expect(nextYearDeadlines(client, year, "2026-11-30")).toEqual([]);
    expect(titles(nextYearDeadlines(client, year, "2026-12-01"))).toEqual(titles(make({ vatFrequency: "quarterly", year: 2027 })));
  });

  it("recognises deadlines created before keys existed", () => {
    const old = year.map((r) => ({ ...r, occurrence_key: null }));
    expect(nextYearDeadlines(client, old, "2026-12-22")).toHaveLength(year.length);
  });

  it("leaves out an obligation the client no longer has", () => {
    const noAdvance = year.filter((r) => r.category !== "advance_payment");
    expect(nextYearDeadlines(client, noAdvance, "2026-12-22").some((r) => r.category === "advance_payment")).toBe(false);
  });

  it("does nothing once next year was started, so a deleted deadline stays deleted", () => {
    const next = make({ vatFrequency: "quarterly", year: 2027 });
    expect(nextYearDeadlines(client, [...year, next[0]], "2026-12-22")).toEqual([]);
  });

  it("does nothing for a client without these deadlines", () => {
    expect(nextYearDeadlines(client, [], "2026-12-22")).toEqual([]);
  });
});

describe("own repeating deadlines", () => {
  const d = (over: Partial<RecurringDeadline> = {}): RecurringDeadline => ({
    id: "root", title: "Payroll Declarations", due_date: "2026-12-15", category: "payroll", recurrence_interval: "monthly", occurrence_key: null, recurrence_day: null, ...over,
  });

  it("creates the next month up to 60 days ahead", () => {
    expect(nextOccurrence(d(), "2026-12-01")).toEqual({ title: "Payroll Declarations", due_date: "2027-01-15", occurrence_key: "root:2027-01", recurrence_day: 15 });
    expect(nextOccurrence(d({ recurrence_interval: "yearly" }), "2026-12-01")).toBeNull();
    expect(nextOccurrence(d({ recurrence_interval: "yearly" }), "2027-11-01")?.due_date).toBe("2027-12-15");
  });

  it("does not drift after a weekend or a short month", () => {
    const first = nextOccurrence(d({ due_date: "2027-01-31" }), "2027-01-10")!; // Sunday
    expect(first).toMatchObject({ due_date: "2027-03-01", occurrence_key: "root:2027-02", recurrence_day: 31 });
    const second = nextOccurrence(d({ ...first, id: "copy" }), "2027-02-10")!;
    expect(second).toMatchObject({ due_date: "2027-03-31", occurrence_key: "root:2027-03", recurrence_day: 31 });
  });

  it("skips occurrences that are already past", () => {
    expect(nextOccurrence(d({ due_date: "2025-01-15" }), "2026-12-20")).toMatchObject({ due_date: "2027-01-15", occurrence_key: "root:2027-01" });
  });

  it("repeats an advance payment every year, because each quarter has its own deadline", () => {
    const va = d({ title: "Advance Tax Payment Q1", category: "advance_payment", recurrence_interval: "quarterly", due_date: "2026-04-10" });
    expect(nextOccurrence(va, "2026-05-01")).toBeNull();
    expect(nextOccurrence(va, "2027-03-01")).toMatchObject({ title: "Advance Tax Payment Q1", due_date: "2027-04-12" });
  });

  it("ignores an unknown interval", () => {
    expect(nextOccurrence(d({ recurrence_interval: null }), "2026-12-01")).toBeNull();
    expect(nextOccurrence(d({ recurrence_interval: "" }), "2026-12-01")).toBeNull();
  });

  it("moves a period named in the title along with the date", () => {
    expect(nextTitle("TVA T4 2026", 3)).toBe("TVA T1 2027");
    expect(nextTitle("Q1 VAT Return", 3)).toBe("Q2 VAT Return");
    expect(nextTitle("Paie décembre 2026", 1)).toBe("Paie janvier 2027");
    expect(nextTitle("Loon December 2026", 1)).toBe("Loon January 2027");
    expect(nextTitle("Loon oktober 2026", 1)).toBe("Loon november 2026");
    expect(nextTitle("Comptes annuels 2026", 12)).toBe("Comptes annuels 2027");
    expect(nextTitle("Budget T1 2026", 12)).toBe("Budget T1 2027");
    expect(nextTitle("Revue du dossier", 1)).toBe("Revue du dossier");
  });
});
