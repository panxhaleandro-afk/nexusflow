import { describe, expect, it } from "vitest";
import { planBelgian, planSame } from "@/lib/bulkDeadlines";
import { belgianDeadlines } from "../../supabase/functions/_shared/recurrence";

const a = { id: "a", client_type: "business", vat_frequency: "quarterly" };
const b = { id: "b", client_type: "business", vat_frequency: null };
const none = { id: "n", client_type: "business", vat_frequency: "none" };
const today = "2026-12-22";

describe("Belgian obligations for many clients", () => {
  it("creates a full year and reports clients without a VAT frequency", () => {
    const plan = planBelgian({ clients: [a, b, none], existing: [], year: 2027, missingVat: "", today });
    expect(plan.rows.filter((r) => r.client_id === "a")).toHaveLength(9); // 4 VAT, 1 corporate tax, 4 advance payments
    expect(plan.rows.filter((r) => r.client_id === "b")).toHaveLength(5);
    expect(plan).toMatchObject({ existing: 0, past: 0, withoutVat: 1 });
  });
  it("uses the chosen frequency only where the client file has none", () => {
    const plan = planBelgian({ clients: [a, b, none], existing: [], year: 2027, missingVat: "monthly", today });
    const vat = (id: string) => plan.rows.filter((r) => r.client_id === id && r.category === "vat_return").length;
    expect([vat("a"), vat("b"), vat("n")]).toEqual([4, 12, 0]);
  });
  it("skips what exists, also when it was saved without a key, and dates that have passed", () => {
    const [first] = belgianDeadlines({ clientId: "a", clientType: "business", vatFrequency: "quarterly", year: 2027 });
    const plan = planBelgian({ clients: [a], existing: [{ client_id: "a", title: first.title, occurrence_key: null }], year: 2027, missingVat: "", today });
    expect(plan.rows).toHaveLength(8);
    expect(plan.existing).toBe(1);
    // Of 2026, only the fourth VAT quarter is still to come.
    const old = planBelgian({ clients: [a], existing: [], year: 2026, missingVat: "", today });
    expect(old.rows.map((r) => r.title)).toEqual(["VAT Return – Q4 2026 (Oct–Dec)"]);
    expect(old.past).toBe(8);
  });
});

it("gives the same deadline to every client that does not have it on that date", () => {
  const deadline = { title: "Envoyer la lettre de mission", due_date: "2027-02-28", category: "other" as const, priority: "medium" as const, recurring: true, recurrence_interval: "yearly", recurrence_day: 28 };
  const existing = [{ client_id: "a", title: deadline.title, due_date: "2027-02-28" }, { client_id: "b", title: deadline.title, due_date: "2026-02-28" }];
  const plan = planSame({ clients: [a, b], existing, deadline });
  expect(plan.rows).toEqual([{ ...deadline, client_id: "b" }]);
  expect(plan.existing).toBe(1);
});
