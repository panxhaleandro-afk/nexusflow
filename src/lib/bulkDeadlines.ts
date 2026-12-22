import type { TablesInsert } from "@/integrations/supabase/types";
import { belgianDeadlines, withoutExisting } from "../../supabase/functions/_shared/recurrence";

interface BulkClient { id: string; client_type: string | null; vat_frequency: string | null }

/** What the preview shows and what is saved. `missingVat` applies only to clients whose file has no VAT frequency. */
export function planBelgian({ clients, existing, year, missingVat, today }: {
  clients: BulkClient[];
  existing: { client_id: string | null; title: string; occurrence_key: string | null }[];
  year: number;
  missingVat: "" | "monthly" | "quarterly";
  today: string;
}) {
  const all = clients.flatMap((c) => belgianDeadlines({ clientId: c.id, clientType: c.client_type, vatFrequency: c.vat_frequency ?? (missingVat || null), year }));
  const missing = withoutExisting(all, existing);
  const rows = missing.filter((r) => r.due_date >= today);
  return { rows, existing: all.length - missing.length, past: missing.length - rows.length, withoutVat: clients.filter((c) => c.vat_frequency === null).length };
}

type SameDeadline = Omit<TablesInsert<"deadlines">, "created_by" | "client_id">;
export function planSame({ clients, existing, deadline }: {
  clients: { id: string }[];
  existing: { client_id: string | null; title: string; due_date: string }[];
  deadline: SameDeadline;
}) {
  const known = new Set(existing.filter((d) => d.title === deadline.title && d.due_date === deadline.due_date).map((d) => d.client_id));
  const rows = clients.filter((c) => !known.has(c.id)).map((c) => ({ ...deadline, client_id: c.id }));
  return { rows, existing: clients.length - rows.length };
}
