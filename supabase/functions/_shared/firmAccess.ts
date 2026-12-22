// Service-role code skips RLS, so it must check ownership itself.
// Mirrors firm_peer_user_ids() (shared clients) and firm_managed_user_ids() (members' own data).
// deno-lint-ignore no-explicit-any
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = { from: (table: string) => any };
type Member = { firm_id: string; user_id: string | null; role: string };

async function rows<T>(query: PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
  const { data, error } = await query;
  if (error) throw error;
  return data ?? [];
}

export interface FirmPeople { owner: string; ids: Set<string> }
export interface FirmScope { peers: Set<string>; managed: Set<string>; firms: (FirmPeople & { manages: boolean })[] }

/** The firm that has both the client and the person who did the work acts for them; a person's own firm comes first. */
export function firmOwnerFor(firms: readonly FirmPeople[], worker: string, clientOwner: string): string {
  const shared = firms.filter((f) => f.ids.has(worker) && f.ids.has(clientOwner));
  return (shared.find((f) => f.owner === clientOwner) ?? shared.find((f) => f.owner === worker) ?? shared[0])?.owner ?? worker;
}

export async function firmScope(db: Db, userId: string): Promise<FirmScope> {
  const [owned, memberships] = await Promise.all([
    rows<{ id: string }>(db.from("firms").select("id").eq("owner_id", userId)),
    rows<Member>(db.from("firm_members").select("firm_id, user_id, role").eq("user_id", userId).eq("status", "active")),
  ]);
  const adminFirms = new Set([...owned.map((f) => f.id), ...memberships.filter((m) => ["admin", "partner"].includes(m.role)).map((m) => m.firm_id)]);
  const firmIds = [...new Set([...adminFirms, ...memberships.map((m) => m.firm_id)])];
  const scope: FirmScope = { peers: new Set([userId]), managed: new Set([userId]), firms: [] };
  if (!firmIds.length) return scope;
  const [firms, members] = await Promise.all([
    rows<{ id: string; owner_id: string }>(db.from("firms").select("id, owner_id").in("id", firmIds)),
    rows<Member>(db.from("firm_members").select("firm_id, user_id, role").in("firm_id", firmIds).eq("status", "active")),
  ]);
  const add = (firmId: string, id: string | null) => {
    if (!id) return;
    scope.peers.add(id);
    if (adminFirms.has(firmId)) scope.managed.add(id);
  };
  firms.forEach((f) => add(f.id, f.owner_id));
  members.forEach((m) => add(m.firm_id, m.user_id));
  scope.firms = firms.map((f) => ({
    owner: f.owner_id, manages: adminFirms.has(f.id),
    ids: new Set([f.owner_id, ...members.flatMap((m) => m.firm_id === f.id && m.user_id ? [m.user_id] : [])]),
  }));
  return scope;
}

/** A receipt may be read only when the expense and the top folder of its path belong to the caller's scope. */
export function canReadReceipt(scope: FirmScope, expense: { created_by: string; document_path?: string | null }): boolean {
  if (!scope.managed.has(expense.created_by)) return false;
  return !expense.document_path || scope.managed.has(expense.document_path.split("/")[0]);
}
