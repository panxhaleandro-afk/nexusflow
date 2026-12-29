import { expect, it } from "vitest";
import { rollDeadlines } from "../../supabase/functions/_shared/rollDeadlines";
import { belgianDeadlines } from "../../supabase/functions/_shared/recurrence";

const active = { id: "c1", client_type: "business", vat_frequency: "quarterly", status: "active" };
const base = { client_id: "c1", clients: active, created_by: "owner", assigned_to: "colleague", obligation_type_id: null, recurrence_day: null, occurrence_key: null, next_created_at: null, recurring: true };

/** Keeps rows in memory and refuses a second row with the same key, like the database. */
function fakeDb(rows: any[], failInsert = false) {
  const db = {
    rows,
    from: () => ({
      select: () => {
        const query = { eq: () => query, order: () => query, range: async (from: number, to: number) => ({ data: rows.slice(from, to + 1).map((r) => ({ ...r })), error: null }) };
        return query;
      },
      upsert: async (values: any[], options: unknown) => {
        expect(options).toEqual({ onConflict: "occurrence_key", ignoreDuplicates: true });
        if (failInsert) return { error: { message: "refused" } };
        for (const v of values) if (!rows.some((r) => r.occurrence_key === v.occurrence_key)) rows.push({ ...base, ...v, id: `new${rows.length}` });
        return { error: null };
      },
      update: (values: any) => ({ in: async (_: string, ids: string[]) => { rows.filter((r) => ids.includes(r.id)).forEach((r) => Object.assign(r, values)); return { error: null }; } }),
    }),
  };
  return db;
}
const own = { ...base, id: "own", title: "Paie", description: "Envoyer", due_date: "2026-12-15", category: "payroll", priority: "high", recurrence_interval: "monthly" };

it("creates the next occurrence once, for the same person and author", async () => {
  const db = fakeDb([{ ...own }]);
  expect(await rollDeadlines(db, "2026-12-01")).toEqual({ created: 1, errors: [] });
  expect(db.rows[1]).toMatchObject({ title: "Paie", description: "Envoyer", due_date: "2027-01-15", occurrence_key: "own:2027-01", created_by: "owner", assigned_to: "colleague", client_id: "c1", recurring: true, recurrence_interval: "monthly" });
  expect(await rollDeadlines(db, "2026-12-01")).toEqual({ created: 0, errors: [] });
});

it("does not bring back an occurrence the user deleted", async () => {
  const db = fakeDb([{ ...own }]);
  await rollDeadlines(db, "2026-12-01");
  db.rows.pop();
  await rollDeadlines(db, "2026-12-02");
  expect(db.rows).toHaveLength(1);
});

it("tries again the next day when saving failed", async () => {
  const db = fakeDb([{ ...own }], true);
  const result = await rollDeadlines(db, "2026-12-01");
  expect(result.created).toBe(0);
  expect(result.errors).toEqual(["refused"]);
  expect(db.rows[0].next_created_at).toBeNull();
});

it("prepares next year in December without repeating the Belgian deadlines one by one", async () => {
  const year = belgianDeadlines({ clientId: "c1", clientType: "business", vatFrequency: "quarterly", year: 2026 }).map((r, i) => ({ ...base, ...r, id: `b${i}` }));
  const db = fakeDb([...year]);
  expect((await rollDeadlines(db, "2026-11-20")).created).toBe(0);
  expect((await rollDeadlines(db, "2026-12-22")).created).toBe(year.length);
  expect((await rollDeadlines(db, "2026-12-23")).created).toBe(0);
  expect(db.rows.slice(year.length).every((r) => r.created_by === "owner" && r.assigned_to === "colleague" && r.occurrence_key.includes("2027"))).toBe(true);
});

it("leaves inactive clients alone, but keeps deadlines without a client", async () => {
  expect((await rollDeadlines(fakeDb([{ ...own, clients: { ...active, status: "inactive" } }]), "2026-12-01")).created).toBe(0);
  expect((await rollDeadlines(fakeDb([{ ...own, client_id: null, clients: null }]), "2026-12-01")).created).toBe(1);
});

it("keeps the VAT rhythm of this year when the client file does not mention one", async () => {
  const client = { ...active, vat_frequency: null };
  const year = belgianDeadlines({ clientId: "c1", clientType: "business", vatFrequency: "monthly", year: 2026 }).map((r, i) => ({ ...base, ...r, clients: client, id: `b${i}` }));
  const db = fakeDb([...year]);
  await rollDeadlines(db, "2026-12-22");
  expect(db.rows.filter((r) => r.occurrence_key.includes(":vat:2027-"))).toHaveLength(12);
  const stopped = fakeDb(year.map((r) => ({ ...r, clients: { ...client, vat_frequency: "none" } })));
  await rollDeadlines(stopped, "2026-12-22");
  expect(stopped.rows.filter((r) => r.occurrence_key.includes(":vat:2027-"))).toHaveLength(0);
});
