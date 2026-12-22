import { fetchAll } from "./fetchAll.ts";
import { isBelgian, nextOccurrence, nextYearDeadlines, type RecurringDeadline } from "./recurrence.ts";

// deno-lint-ignore no-explicit-any
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = { from: (table: string) => any };
interface Row extends RecurringDeadline {
  description: string | null;
  priority: string;
  client_id: string | null;
  created_by: string;
  assigned_to: string | null;
  obligation_type_id: string | null;
  next_created_at: string | null;
  clients: { id: string; client_type: string | null; vat_frequency: string | null; status: string } | null;
}

/** Daily job, with the service role: creates what comes next for every repeating deadline. Safe to run again. */
export async function rollDeadlines(db: Db, today: string): Promise<{ created: number; errors: string[] }> {
  const rows = await fetchAll<Row>((from, to) => db.from("deadlines")
    .select("id, title, description, due_date, category, priority, recurrence_interval, occurrence_key, recurrence_day, client_id, created_by, assigned_to, obligation_type_id, next_created_at, clients(id, client_type, vat_frequency, status)")
    .eq("recurring", true).eq("is_test_data", false).order("id").range(from, to));

  const errors: string[] = [];
  let created = 0;
  const save = async (values: object[], sources: string[] = []) => {
    for (let i = 0; i < values.length; i += 500) {
      const chunk = values.slice(i, i + 500);
      const { error } = await db.from("deadlines").upsert(chunk, { onConflict: "occurrence_key", ignoreDuplicates: true });
      if (error) { errors.push(error.message); continue; }
      created += chunk.length;
      const done = sources.slice(i, i + 500);
      if (!done.length) continue;
      const marked = await db.from("deadlines").update({ next_created_at: new Date().toISOString() }).in("id", done);
      if (marked.error) errors.push(marked.error.message);
    }
  };

  const belgian = new Map<string, Row[]>();
  const next: object[] = [], sources: string[] = [];
  for (const row of rows) {
    if (row.clients && row.clients.status !== "active") continue;
    if (row.client_id && isBelgian(row)) {
      belgian.set(row.client_id, [...(belgian.get(row.client_id) ?? []), row]);
      continue;
    }
    const following = row.next_created_at ? null : nextOccurrence(row, today);
    if (!following) continue;
    const { description, category, priority, recurrence_interval, client_id, created_by, assigned_to, obligation_type_id } = row;
    next.push({ description, category, priority, recurrence_interval, client_id, created_by, assigned_to, obligation_type_id, recurring: true, ...following });
    sources.push(row.id);
  }
  await save(next, sources);

  const nextYear = [...belgian.values()].flatMap((list) => list[0].clients
    ? nextYearDeadlines(list[0].clients, list, today).map((deadline) => {
      const source = list.find((row) => row.category === deadline.category) ?? list[0];
      return { ...deadline, created_by: source.created_by, assigned_to: source.assigned_to };
    })
    : []);
  await save(nextYear);
  return { created, errors };
}
