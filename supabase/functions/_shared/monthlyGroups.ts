// Pure grouping of the monthly run: one draft per debtor, created under the firm owner.
// Shared by the edge function and Vitest. prepare_monthly_invoice re-reads and checks every source.
import { billingClientId, type BillingClient } from "./billingClient.ts";

export interface MonthlySource { id: string; created_by: string; client_id: string }
export interface MonthlyEntry extends MonthlySource { hourly_rate: number | null }
export interface MonthlyClient extends BillingClient { created_by: string }
export interface MonthlyFirm { id: string; owner_id: string }
export interface MonthlyMember { firm_id: string; user_id: string | null; role: string }
export interface MonthlyGroup { user: string; client: string; clientName: string; entries: MonthlyEntry[]; expenses: MonthlySource[]; fees: MonthlySource[] }

interface MonthlyInput {
  entries: MonthlyEntry[]; expenses: MonthlySource[]; fees: MonthlySource[];
  clients: MonthlyClient[]; firms: MonthlyFirm[]; members: MonthlyMember[];
}

export function monthlyGroups(d: MonthlyInput): { groups: MonthlyGroup[]; errors: Map<string, string[]> } {
  const clients = new Map(d.clients.map((c) => [c.id, c]));
  const people = d.firms.map((f) => ({
    owner: f.owner_id,
    ids: new Set([f.owner_id, ...d.members.flatMap((m) => m.firm_id === f.id && m.user_id ? [m.user_id] : [])]),
  }));
  // The firm that has both the client and the person who did the work bills it; a person's own firm comes first.
  const biller = (worker: string, clientOwner: string) => {
    const shared = people.filter((f) => f.ids.has(worker) && f.ids.has(clientOwner));
    return (shared.find((f) => f.owner === clientOwner) ?? shared.find((f) => f.owner === worker) ?? shared[0])?.owner ?? worker;
  };

  const groups = new Map<string, MonthlyGroup>();
  const problems = new Map<string, Set<string>>();
  const missingRates = new Map<string, { user: string; name: string; count: number }>();
  const report = (user: string, message: string) => problems.set(user, (problems.get(user) ?? new Set()).add(message));

  const add = <K extends "entries" | "expenses" | "fees">(kind: K, item: MonthlyGroup[K][number]) => {
    const source = clients.get(item.client_id);
    const user = biller(item.created_by, source?.created_by ?? item.created_by);
    let target: string;
    try {
      target = billingClientId(item.client_id, [source, clients.get(source?.billing_client_id ?? "")].filter((c) => c !== undefined));
    } catch (error) {
      report(user, `${source?.company_name ?? item.client_id} : ${error instanceof Error ? error.message : "liaison de facturation invalide"}`);
      return;
    }
    const key = `${user}|${target}`;
    const clientName = clients.get(target)?.company_name ?? target;
    if (kind === "entries" && (item as MonthlyEntry).hourly_rate === null) {
      const missing = missingRates.get(key) ?? { user, name: clientName, count: 0 };
      missing.count++;
      missingRates.set(key, missing);
      return;
    }
    const group = groups.get(key) ?? { user, client: target, clientName, entries: [], expenses: [], fees: [] };
    (group[kind] as MonthlyGroup[K][number][]).push(item);
    groups.set(key, group);
  };
  d.entries.forEach((e) => add("entries", e));
  d.expenses.forEach((x) => add("expenses", x));
  d.fees.forEach((f) => add("fees", f));
  for (const m of missingRates.values()) report(m.user, `${m.name} : ${m.count} prestation(s) sans tarif horaire, non facturée(s)`);

  return { groups: [...groups.values()], errors: new Map([...problems].map(([user, messages]) => [user, [...messages]])) };
}

/** A manual run covers the caller, and the firm owner when the caller manages that firm. */
export function monthlyRunUsers(caller: string, firms: MonthlyFirm[], members: MonthlyMember[]): Set<string> {
  const managed = new Set(members.filter((m) => m.user_id === caller && ["admin", "partner"].includes(m.role)).map((m) => m.firm_id));
  return new Set([caller, ...firms.filter((f) => managed.has(f.id)).map((f) => f.owner_id)]);
}
